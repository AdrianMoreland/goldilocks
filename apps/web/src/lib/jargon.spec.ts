import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { splitFrontmatter, splitSections } from "@goldilocks/shared-types"
import { describe, expect, it } from "vitest"
import { JARGON, JARGON_WORDS } from "./jargon"

const dir = fileURLToPath(new URL("../../../../docs/sops", import.meta.url))
const sops = readdirSync(dir).map((file) => readFileSync(join(dir, file), "utf8"))

describe("the words behind the ? help", () => {
    it("has the ten words of the card", () => {
        expect(JARGON_WORDS).toEqual(["Spot", "Premium", "Discount", "Price", "Buyback", "Spread", "Melt", "Bonded", "Market mode", "Freeze"])
    })

    it("links only to approved procedures and headings that exist", () => {
        for (const word of JARGON_WORDS) {
            const { target } = JARGON[word]
            // No procedure explains these two yet.
            if (word === "Market mode" || word === "Freeze") {
                expect(target).toBeUndefined()
                continue
            }
            const sop = sops.find((text) => text.includes(`\nslug: ${target?.slug}\n`))
            expect(sop, word).toBeDefined()
            expect(sop, word).toContain("\nstatus: approved\n")
            if (target?.anchor) expect(splitSections(splitFrontmatter(sop!)?.body ?? "").map((s) => s.anchor), word).toContain(target.anchor)
        }
    })

    it("never says Sell or Buy", () => {
        for (const word of JARGON_WORDS) expect(`${JARGON[word].meaning} ${JARGON[word].example}`).not.toMatch(/\b(sell|buy)\b price/i)
    })
})
