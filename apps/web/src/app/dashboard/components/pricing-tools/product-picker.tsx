import { Check, ChevronDown } from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuPortal,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { productMenu } from "@/lib/product-menu"

interface ProductPickerProps {
    /** The products of this line's metal only. */
    products: { id: number; name: string }[]
    value: number | null
    onChange: (productId: number) => void
    label: string
}

/** The Trade tool's product menu: bars at the top level, coins under their family. */
export function ProductPicker({ products, value, onChange, label }: ProductPickerProps) {
    const selected = products.find((p) => p.id === value)
    const item = (product: { id: number; name: string }) => (
        <DropdownMenuItem key={product.id} onSelect={() => onChange(product.id)} className="cursor-pointer text-xs max-[900px]:min-h-[44px] max-[900px]:text-sm">
            <span className="flex-1">{product.name}</span>
            {product.id === value && <Check className="size-3.5" aria-hidden />}
        </DropdownMenuItem>
    )

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className="bg-background flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-between gap-1 rounded-lg px-3 text-xs max-[900px]:h-[44px] max-[900px]:text-sm"
                aria-label={label}
                title={selected?.name}
            >
                <span className={selected ? "truncate" : "text-muted-foreground truncate"}>{selected?.name ?? "Select a product"}</span>
                <ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] min-w-52 overflow-y-auto">
                {productMenu(products).map((entry) =>
                    entry.kind === "product" ? (
                        item(entry.product)
                    ) : (
                        <DropdownMenuSub key={entry.family}>
                            <DropdownMenuSubTrigger className="cursor-pointer text-xs max-[900px]:min-h-[44px] max-[900px]:text-sm">
                                {entry.family}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuPortal>
                                <DropdownMenuSubContent collisionPadding={8} className="max-h-72 overflow-y-auto">
                                    {entry.products.map(item)}
                                </DropdownMenuSubContent>
                            </DropdownMenuPortal>
                        </DropdownMenuSub>
                    ),
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
