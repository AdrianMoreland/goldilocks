// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import type { FeedStatus } from "@/hooks/use-market-data.hook"
import { DataFreshnessIndicator } from "./data-freshness-indicator"

const at = "2026-01-05T10:00:00.000Z"
const show = (feedStatus: FeedStatus, { paused = false, snapshotAt = at as string | null } = {}) =>
    render(
        <DataFreshnessIndicator
            freshness={{ state: "fresh", priceAgeMs: 60_000, fetchAgeMs: 60_000 } as never}
            snapshotAt={snapshotAt}
            lastFetchAt={snapshotAt}
            autoRefreshPaused={paused}
            feedStatus={feedStatus}
        />,
    )

describe("feed status label", () => {
    afterEach(cleanup)

    it.each([
        ["live", "Live"],
        ["retrying", "Retrying"],
        ["offline", "Offline"],
    ] as const)("shows %s", (status, label) => {
        show(status)
        expect(screen.getByText(label)).toBeTruthy()
    })

    it("does not say Live while paused or before any price has arrived", () => {
        show("live", { paused: true })
        show("live", { snapshotAt: null })
        expect(screen.queryByText("Live")).toBeNull()
    })
})
