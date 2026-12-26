import { Navigate, useLocation } from "react-router-dom"
import { preview } from "@/config/features"
import { adminTabSection } from "./sections"

/**
 * An address that moved into Manage: sent there, query string kept, while the switch is on; the page it always was
 * while it is off. Put it inside the address's own guard, so the guard still answers first.
 */
export function MovedToManage({ section, children }: { section: "admin" | "rules" | "project"; children: React.ReactNode }) {
    const { search, hash } = useLocation()
    if (!preview.v15) return <>{children}</>
    const params = new URLSearchParams(search)
    let target: string = section
    if (section === "admin") {
        target = adminTabSection(params.get("tab"))
        params.delete("tab")
    }
    const query = params.toString()
    return <Navigate to={`/manage/${target}${query ? `?${query}` : ""}${hash}`} replace />
}
