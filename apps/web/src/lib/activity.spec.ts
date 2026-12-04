import { beforeEach, describe, expect, it } from 'vitest'
import { IDLE_AFTER_MS, noteInput, resetActivityQueue, takeBatch, tick, trackAction, trackView } from './activity'

describe('activity queue', () => {
    beforeEach(() => resetActivityQueue())

    it('is empty until something happens', () => {
        expect(takeBatch()).toBeNull()
    })

    it('records views by area and tags actions with the current area', () => {
        trackView('/orders/12')
        trackAction('price.copy', '1oz Gold · Price')
        const batch = takeBatch()
        expect(batch?.events.map((e) => [e.kind, e.area, e.action])).toEqual([
            ['view', 'orders', undefined],
            ['action', 'orders', 'price.copy'],
        ])
        expect(takeBatch()).toBeNull()
    })

    it('counts time only while the tab is visible and recently touched', () => {
        const now = 1_000_000
        noteInput(now)
        tick(5, now + 1000, true)
        tick(5, now + 1000, false)
        tick(5, now + IDLE_AFTER_MS + 1, true)
        expect(takeBatch()).toEqual({ events: [], activeSeconds: 5 })
    })

    it('sends at most 50 events per batch and keeps the rest', () => {
        for (let i = 0; i < 60; i++) trackView('/dashboard')
        expect(takeBatch()?.events).toHaveLength(50)
        expect(takeBatch()?.events).toHaveLength(10)
    })

    it('shortens long details', () => {
        trackAction('price.copy', 'x'.repeat(300))
        expect(takeBatch()?.events[0].detail).toHaveLength(120)
    })
})
