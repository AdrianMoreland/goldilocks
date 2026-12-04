import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import type { ActivityOverview, ActivityPersonDetail, AnalyticsPreset } from '@goldilocks/shared-types'
import { useApiClient } from '@/api/api-client'
import { useAuth } from '@/contexts/auth-context'
import { queryKeys } from '@/lib/query-keys'

/** Admin Console · Activity. Shapes come from shared-types; the server builds them. */
export function useActivityOverview(preset: AnalyticsPreset) {
    const client = useApiClient()
    const { user } = useAuth()
    return useQuery({
        queryKey: queryKeys.activity.overview(user?.id ?? '', preset),
        queryFn: () => client.get(`/admin/activity?preset=${preset}`, z.custom<ActivityOverview>()),
        enabled: !!user,
        staleTime: 60_000,
        refetchInterval: 60_000,
    })
}

export function useActivityPerson(id: string | null, preset: AnalyticsPreset) {
    const client = useApiClient()
    const { user } = useAuth()
    return useQuery({
        queryKey: queryKeys.activity.person(user?.id ?? '', id ?? '', preset),
        queryFn: () => client.get(`/admin/activity/people/${id}?preset=${preset}`, z.custom<ActivityPersonDetail>()),
        enabled: !!user && !!id,
        staleTime: 60_000,
    })
}
