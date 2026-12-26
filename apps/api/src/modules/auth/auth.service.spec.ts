import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import type { AuthProviderPort } from './auth-provider.port';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AuditLogService } from '../audit-log/audit-log.service';
import type { CreateUserRequest } from '@goldilocks/shared-types';

const dto: CreateUserRequest = {
    email: 'new@example.com',
    password: 'a-long-enough-password',
    firstName: 'New',
    lastName: 'Person',
    role: 'SALES',
    admin: false,
    branchId: null,
};

function build() {
    const provider = {
        signInWithPassword: jest.fn(),
        verifyToken: jest.fn(),
        refreshSession: jest.fn(),
        createIdentity: jest
            .fn()
            .mockResolvedValue({ id: 'id-1', email: dto.email }),
        deleteIdentity: jest.fn().mockResolvedValue(undefined),
        verifyInvite: jest
            .fn()
            .mockResolvedValue({ id: 'id-2', email: 'invited@example.com' }),
        setPassword: jest.fn().mockResolvedValue(undefined),
        inviteIdentity: jest
            .fn()
            .mockResolvedValue({ id: 'id-2', email: 'invited@example.com' }),
    };
    const prisma = {
        user: {
            create: jest.fn(),
            findUnique: jest.fn(),
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({}),
        },
        $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((run: (tx: unknown) => unknown) =>
        run(prisma),
    );
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new AuthService(
        provider satisfies AuthProviderPort,
        prisma as unknown as PrismaService,
        audit as unknown as AuditLogService,
    );
    return { service, provider, prisma, audit };
}

describe('AuthService.createUser', () => {
    it('creates the identity first and uses its id for the User row', async () => {
        const { service, provider, prisma, audit } = build();
        prisma.user.create.mockResolvedValue({
            id: 'id-1',
            email: dto.email,
            firstName: 'New',
            lastName: 'Person',
            role: 'SALES',
            admin: false,
            isActive: true,
        });

        const result = await service.createUser(dto, 'boss@example.com');

        expect(provider.createIdentity).toHaveBeenCalledWith(
            dto.email,
            dto.password,
        );
        expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({
            id: 'id-1',
            password: '',
        });
        expect(result).toMatchObject({ id: 'id-1', email: dto.email });
        expect(audit.record).toHaveBeenCalledWith(
            'boss@example.com',
            'user',
            'created new@example.com (SALES)',
            prisma,
        );
        expect(provider.deleteIdentity).not.toHaveBeenCalled();
    });

    it('rolls the identity back and rethrows when the User row cannot be written', async () => {
        const { service, provider, prisma } = build();
        const failure = new Error('unique constraint');
        prisma.user.create.mockRejectedValue(failure);

        await expect(service.createUser(dto, 'boss@example.com')).rejects.toBe(
            failure,
        );
        expect(provider.deleteIdentity).toHaveBeenCalledWith('id-1');
    });

    it('rolls the identity back when the audit entry cannot be written', async () => {
        const { service, provider, prisma, audit } = build();
        prisma.user.create.mockResolvedValue({ id: 'id-1' });
        const failure = new Error('audit down');
        audit.record.mockRejectedValue(failure);

        await expect(service.createUser(dto, 'boss@example.com')).rejects.toBe(
            failure,
        );
        expect(provider.deleteIdentity).toHaveBeenCalledWith('id-1');
    });

    it('still surfaces the original error if the rollback itself fails', async () => {
        const { service, provider, prisma } = build();
        const failure = new Error('unique constraint');
        prisma.user.create.mockRejectedValue(failure);
        provider.deleteIdentity.mockRejectedValue(new Error('supabase down'));

        await expect(service.createUser(dto, 'boss@example.com')).rejects.toBe(
            failure,
        );
    });

    it('does not touch the database when the provider rejects the identity', async () => {
        const { service, provider, prisma } = build();
        provider.createIdentity.mockRejectedValue(
            new ConflictException('exists'),
        );

        await expect(
            service.createUser(dto, 'boss@example.com'),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(prisma.user.create).not.toHaveBeenCalled();
        expect(provider.deleteIdentity).not.toHaveBeenCalled();
    });
});

describe('AuthService.refresh', () => {
    const session = {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        identity: { id: 'id-1', email: 'staff@example.com' },
    };
    const row = {
        id: 'id-1',
        email: 'staff@example.com',
        firstName: 'Staff',
        lastName: 'Member',
        role: 'SALES',
        admin: false,
        isActive: true,
    };

    it('returns the rotated tokens together with the current user', async () => {
        const { service, provider, prisma } = build();
        provider.refreshSession.mockResolvedValue(session);
        prisma.user.findUnique.mockResolvedValue(row);

        const result = await service.refresh('old-refresh');

        expect(provider.refreshSession).toHaveBeenCalledWith('old-refresh');
        expect(result).toMatchObject({
            accessToken: 'new-access',
            refreshToken: 'new-refresh',
            user: { id: 'id-1', email: 'staff@example.com', admin: false },
        });
    });

    it('refuses to renew the session of an account deactivated since sign-in', async () => {
        const { service, provider, prisma } = build();
        provider.refreshSession.mockResolvedValue(session);
        prisma.user.findUnique.mockResolvedValue({ ...row, isActive: false });

        await expect(service.refresh('old-refresh')).rejects.toBeInstanceOf(
            UnauthorizedException,
        );
    });

    it('lets the provider rejection through when the refresh token is no longer valid', async () => {
        const { service, provider } = build();
        provider.refreshSession.mockRejectedValue(
            new UnauthorizedException('expired'),
        );

        await expect(service.refresh('stale')).rejects.toBeInstanceOf(
            UnauthorizedException,
        );
    });
});

describe('AuthService.login', () => {
    it('hands back the provider refresh token so the web app can renew the session', async () => {
        const { service, provider, prisma } = build();
        provider.signInWithPassword.mockResolvedValue({
            accessToken: 'a',
            refreshToken: 'r',
            identity: { id: 'id-1', email: 'staff@example.com' },
        });
        prisma.user.findUnique.mockResolvedValue({
            id: 'id-1',
            email: 'staff@example.com',
            firstName: 'S',
            lastName: 'M',
            role: 'SALES',
            admin: false,
            isActive: true,
        });

        const result = await service.login('staff@example.com', 'pw');

        expect(result.accessToken).toBe('a');
        expect(result.refreshToken).toBe('r');
    });

    it('records the sign-in time, and still signs in if that write fails', async () => {
        const { service, provider, prisma } = build();
        provider.signInWithPassword.mockResolvedValue({
            accessToken: 'a',
            refreshToken: 'r',
            identity: { id: 'id-1', email: 'staff@example.com' },
        });
        prisma.user.findUnique.mockResolvedValue({
            id: 'id-1',
            email: 'staff@example.com',
            firstName: 'S',
            lastName: 'M',
            role: 'SALES',
            admin: false,
            isActive: true,
        });
        prisma.user.update.mockRejectedValueOnce(new Error('db busy'));

        await expect(
            service.login('staff@example.com', 'pw'),
        ).resolves.toMatchObject({ accessToken: 'a' });
        expect(prisma.user.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 'id-1' },
                data: { lastLoginAt: expect.any(Date) },
            }),
        );
    });
});

describe('AuthService.inviteUser', () => {
    it('refuses an email that already has an account before touching the provider', async () => {
        const { service, provider, prisma } = build();
        prisma.user.findFirst.mockResolvedValue({ id: 'id-9' });
        await expect(
            service.inviteUser(
                {
                    email: 'Pending@Example.com',
                    firstName: 'P',
                    lastName: 'E',
                    role: 'SALES',
                    admin: false,
                    branchId: null,
                },
                'boss@example.com',
            ),
        ).rejects.toThrow('already exists');
        expect(provider.inviteIdentity).not.toHaveBeenCalled();
        expect(provider.deleteIdentity).not.toHaveBeenCalled();
        expect(prisma.user.findFirst).toHaveBeenCalledWith({
            where: {
                email: { equals: 'Pending@Example.com', mode: 'insensitive' },
            },
            select: { id: true },
        });
    });

    it('never deletes an identity that already had an account when the row write fails', async () => {
        const { service, provider, prisma } = build();
        prisma.user.create.mockRejectedValue(new Error('P2002'));
        prisma.user.findUnique.mockResolvedValue({ id: 'id-2' });
        await expect(
            service.inviteUser(
                {
                    email: 'invited@example.com',
                    firstName: 'In',
                    lastName: 'Vited',
                    role: 'SALES',
                    admin: false,
                    branchId: null,
                },
                'boss@example.com',
            ),
        ).rejects.toThrow('P2002');
        expect(provider.deleteIdentity).not.toHaveBeenCalled();
    });

    it('invites at the provider (no password) and audits it as invited', async () => {
        const { service, provider, prisma, audit } = build();
        prisma.user.create.mockResolvedValue({
            id: 'id-2',
            email: 'invited@example.com',
            firstName: 'In',
            lastName: 'Vited',
            role: 'SALES',
            admin: false,
            isActive: true,
        });

        await service.inviteUser(
            {
                email: 'invited@example.com',
                firstName: 'In',
                lastName: 'Vited',
                role: 'SALES',
                admin: false,
                branchId: null,
            },
            'boss@example.com',
        );

        expect(provider.inviteIdentity).toHaveBeenCalledWith(
            'invited@example.com',
        );
        expect(provider.createIdentity).not.toHaveBeenCalled();
        expect(prisma.user.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ id: 'id-2', password: '' }),
            }),
        );
        // A new person starts on the Simple pricing table.
        const [[created]] = prisma.user.create.mock.calls as [
            [
                {
                    data: {
                        preference: { create: { data: { detail: string } } };
                    };
                },
            ],
        ];
        expect(created.data.preference.create.data.detail).toBe('simple');
        expect(audit.record).toHaveBeenCalledWith(
            'boss@example.com',
            'user',
            'invited invited@example.com (SALES)',
            prisma,
        );
    });
});

describe('AuthService.acceptInvite', () => {
    const invited = {
        id: 'id-2',
        email: 'invited@example.com',
        firstName: 'In',
        lastName: 'Vited',
        role: 'SALES',
        admin: false,
        isActive: true,
        lastLoginAt: null,
    };

    it('sets the password, then signs the person in with it', async () => {
        const { service, provider, prisma } = build();
        prisma.user.findUnique.mockResolvedValue(invited);
        provider.signInWithPassword.mockResolvedValue({
            accessToken: 'a',
            refreshToken: 'r',
            identity: { id: 'id-2', email: invited.email },
        });

        await expect(
            service.acceptInvite('link-token', 'a-new-password'),
        ).resolves.toMatchObject({ accessToken: 'a', refreshToken: 'r' });

        expect(provider.verifyInvite).toHaveBeenCalledWith('link-token');
        expect(provider.setPassword).toHaveBeenCalledWith(
            'id-2',
            'a-new-password',
        );
        expect(provider.signInWithPassword).toHaveBeenCalledWith(
            invited.email,
            'a-new-password',
        );
    });

    it.each([
        ['has signed in before', { ...invited, lastLoginAt: new Date() }],
        ['is deactivated', { ...invited, isActive: false }],
        ['has no account in this app', null],
    ])('changes nothing when the person %s', async (_why, row) => {
        const { service, provider, prisma } = build();
        prisma.user.findUnique.mockResolvedValue(row);
        await expect(
            service.acceptInvite('link-token', 'a-new-password'),
        ).rejects.toThrow('not valid or has expired');
        expect(provider.setPassword).not.toHaveBeenCalled();
    });
});

describe('AuthService ui settings', () => {
    const row = {
        id: 'u1',
        email: 'g@example.com',
        firstName: 'G',
        lastName: 'H',
        role: 'SALES',
        admin: false,
        isActive: true,
        branch: null,
    };

    it('returns the saved look with the session user', async () => {
        const { service, prisma } = build();
        prisma.user.findUnique.mockResolvedValue({
            ...row,
            uiSettings: { mode: 'light', look: { font: 'inter' } },
        });
        await expect(service.me('u1')).resolves.toMatchObject({
            uiSettings: { mode: 'light', look: { font: 'inter' } },
        });
    });

    it('reads a missing or malformed value as never chosen', async () => {
        const { service, prisma } = build();
        prisma.user.findUnique.mockResolvedValueOnce({
            ...row,
            uiSettings: null,
        });
        await expect(service.me('u1')).resolves.toMatchObject({
            uiSettings: null,
        });
        prisma.user.findUnique.mockResolvedValueOnce({
            ...row,
            uiSettings: { mode: 'sepia' },
        });
        await expect(service.me('u1')).resolves.toMatchObject({
            uiSettings: null,
        });
    });

    it('saves the look on the signed-in account only', async () => {
        const { service, prisma } = build();
        prisma.user.update.mockResolvedValue({});
        await service.saveUiSettings('u1', { mode: 'dark', look: null });
        expect(prisma.user.update).toHaveBeenCalledWith({
            where: { id: 'u1' },
            data: { uiSettings: { mode: 'dark', look: null } },
        });
    });
});
