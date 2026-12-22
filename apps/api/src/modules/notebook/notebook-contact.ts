import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { NotebookContactInput } from '@goldilocks/shared-types';
import type { Prisma } from '../../../prisma/generated/client';

/** Digits only, Irish numbers in national form, so +353 87... and 087... are the same number. */
export function phoneKey(phone: string | null | undefined): string | null {
    let digits = (phone ?? '').replace(/\D/g, '');
    if (digits.startsWith('00353')) digits = `0${digits.slice(5)}`;
    else if (digits.startsWith('353')) digits = `0${digits.slice(3)}`;
    return digits.replace(/^00(?=\d)/, '0') || null;
}

interface Fields {
    name: string | null;
    email: string | null;
    phone: string | null;
    customerId: number | null;
}

const empty = (f: Fields) =>
    !f.name && !f.email && !f.phone && f.customerId === null;

/** True when writing `next` over `held` would lose or change something that is already there. */
function differs(held: Fields, next: NotebookContactInput): boolean {
    const clash = (
        a: string | null,
        b: string | null | undefined,
        key: (s: string) => string | null,
    ) => b !== undefined && !!a && key(a) !== key(b ?? '');
    const lower = (s: string) => s.toLowerCase();
    return (
        clash(held.name, next.name, lower) ||
        clash(held.email, next.email, lower) ||
        clash(held.phone, next.phone, phoneKey)
    );
}

export interface ContactChange {
    contactId?: number;
    contact?: NotebookContactInput | null;
}

/**
 * Works out which contact a note points to after a save. Returns undefined when the save says nothing about it.
 * A contact that other notes also use is never overwritten: different details make a new one, so correcting one
 * note cannot change who another note was about.
 */
export async function resolveContact(
    tx: Prisma.TransactionClient,
    authorId: string,
    current: { noteId: number | null; contactId: number | null },
    change: ContactChange,
): Promise<number | null | undefined> {
    const { contact: input, contactId } = change;
    if (input === null) return null;
    if (input === undefined && contactId === undefined) return undefined;

    const targetId = contactId ?? current.contactId;
    const target = targetId
        ? await tx.notebookContact.findFirst({
              where: { id: targetId, authorId },
          })
        : null;
    if (contactId !== undefined && !target) {
        throw new NotFoundException('Contact not found.');
    }
    if (input === undefined) return target?.id ?? null;

    if (input.customerId) {
        const customer = await tx.customer.findUnique({
            where: { id: input.customerId },
            select: { id: true },
        });
        if (!customer) throw new BadRequestException('Unknown customer.');
    }

    const shared = target
        ? (await tx.notebookNote.count({
              where: {
                  contactId: target.id,
                  ...(current.noteId ? { id: { not: current.noteId } } : {}),
              },
          })) > 0
        : false;
    const fork = !!target && shared && differs(target, input);
    const held: Fields = target ?? {
        name: null,
        email: null,
        phone: null,
        customerId: null,
    };
    const text = (next: string | null | undefined, was: string | null) =>
        next === undefined ? was : next || null;
    // A different name is a different person, so their customer link does not come along.
    const otherPerson =
        fork && differs({ ...held, email: null, phone: null }, input);
    const fields: Fields = {
        name: text(input.name, held.name),
        email: text(input.email, held.email),
        phone: text(input.phone, held.phone),
        customerId:
            input.customerId !== undefined
                ? input.customerId
                : otherPerson
                  ? null
                  : held.customerId,
    };
    if (empty(fields)) return null;

    const data = { ...fields, phoneKey: phoneKey(fields.phone) };
    if (target && !fork) {
        await tx.notebookContact.update({ where: { id: target.id }, data });
        return target.id;
    }
    const made = await tx.notebookContact.create({
        data: { ...data, authorId },
        select: { id: true },
    });
    return made.id;
}

/** A contact exists only while a note uses it, so deleting notes deletes the details with them. */
export async function dropUnusedContacts(
    tx: Prisma.TransactionClient,
    authorId: string,
): Promise<void> {
    await tx.notebookContact.deleteMany({
        where: { authorId, notes: { none: {} } },
    });
}
