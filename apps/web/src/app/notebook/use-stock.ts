import { useQuery } from "@tanstack/react-query"
import { useNotebookApi } from "@/api/notebook.api"
import { useMyPermissions } from "@/api/permissions.api"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"

/** Whether this person may see stock levels; the API checks the same. */
export function useCanSeeStock(): boolean {
    const { capabilities } = useAuth()
    return useMyPermissions().can("feature.stock-levels") && capabilities.pricingWorkbook
}

/** Stock beside a product line. Nothing is asked for, or said, without the permission. */
export function useStockLines(productIds: number[]): (productId: number) => string | null {
    const api = useNotebookApi()
    const { user } = useAuth()
    const allowed = useCanSeeStock()
    const ids = [...new Set(productIds)].sort((a, b) => a - b).slice(0, 100)
    const stock = useQuery({
        queryKey: queryKeys.notebook.stock(user?.id ?? "", ids),
        queryFn: () => api.stock(ids),
        enabled: allowed && ids.length > 0,
        staleTime: 60_000,
    })
    return (productId) => {
        const level = allowed ? stock.data?.levels.find((l) => l.productId === productId) : undefined
        if (!level) return null
        const branch = stock.data?.branch
        return branch ? `${branch.name}: ${level.here} in stock (${level.total} across all locations)` : `${level.total} in stock`
    }
}
