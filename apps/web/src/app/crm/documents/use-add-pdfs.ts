import { useEffect, useRef } from "react"
import { useMutation } from "@tanstack/react-query"

/**
 * Reads several PDFs one after another and adds each to what is there. A file that cannot be read or added is
 * reported by name and the rest still go in.
 */
export function useAddPdfs<T>(current: T | null, read: (file: File) => Promise<T>, merge: (current: T | null, next: T) => { found: T; refused: string | null }, set: (found: T) => void) {
    // the latest value, so edits made while a file is being read are kept
    const latest = useRef(current)
    useEffect(() => {
        latest.current = current
    }, [current])
    return useMutation({
        mutationFn: async (files: File[]) => {
            const problems: string[] = []
            for (const file of files) {
                try {
                    const next = await read(file)
                    const { found, refused } = merge(latest.current, next)
                    if (refused) problems.push(`${file.name}: ${refused}`)
                    latest.current = found
                    set(found)
                } catch (e) {
                    problems.push(`${file.name}: ${e instanceof Error ? e.message : "could not be read."}`)
                }
            }
            return problems
        },
    })
}
