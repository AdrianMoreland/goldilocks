// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { server } from "./server"

function Loader() {
    const [answer, setAnswer] = useState("nothing yet")
    const load = async () => setAnswer(await (await fetch("http://api.test/hello")).text())
    return (
        <button type="button" onClick={() => void load()}>
            {answer}
        </button>
    )
}

describe("web test set-up", () => {
    it("renders a component, clicks it and answers its request from the mocked API", async () => {
        server.use(http.get("http://api.test/hello", () => HttpResponse.text("hello")))
        render(<Loader />)
        await userEvent.click(screen.getByRole("button", { name: "nothing yet" }))
        expect(await screen.findByRole("button", { name: "hello" })).toBeInTheDocument()
    })
})
