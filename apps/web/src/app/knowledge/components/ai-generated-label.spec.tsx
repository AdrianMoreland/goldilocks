import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AiGeneratedLabel } from "./assistant-panel"

describe("AiGeneratedLabel", () => {
    it("says the answer is AI-generated and should be checked", () => {
        expect(renderToString(<AiGeneratedLabel />)).toContain("AI-generated - check before use")
    })
})
