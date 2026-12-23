import * as React from "react"

/** Redraws the caller when the day changes: nothing else may, and "today" must not stay yesterday. */
export function useDay() {
    const [, setDay] = React.useState(() => new Date().toDateString())
    React.useEffect(() => {
        const timer = setInterval(() => setDay(new Date().toDateString()), 30_000)
        return () => clearInterval(timer)
    }, [])
}
