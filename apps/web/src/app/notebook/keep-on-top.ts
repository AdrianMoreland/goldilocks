import * as React from "react"

/** "Keep on top": Document Picture-in-Picture, where the browser has it (Chrome and Edge). */

interface PictureInPicture {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>
}

const api = () => (window as Window & { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture

/** The floating window starts empty: it needs the page's styles and theme. */
function dress(target: Document) {
    document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => target.head.append(node.cloneNode(true)))
    target.documentElement.className = document.documentElement.className
    target.documentElement.style.cssText = document.documentElement.style.cssText
    target.body.className = "bg-background text-foreground"
    target.title = document.title
}

export function useKeepOnTop() {
    const [floating, setFloating] = React.useState<Window | null>(null)
    const open = React.useCallback(async () => {
        const view = await api()?.requestWindow({ width: 480, height: 640 })
        if (!view) return
        dress(view.document)
        view.addEventListener("pagehide", () => setFloating(null))
        setFloating(view)
    }, [])
    const close = React.useCallback(() => floating?.close(), [floating])
    React.useEffect(() => () => floating?.close(), [floating])
    return { supported: !!api(), floating, open, close }
}
