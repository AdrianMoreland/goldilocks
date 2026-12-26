import { BrowserRouter as Router } from 'react-router-dom'
import { ThemeProvider } from '@/components/theme-provider'
import { SidebarConfigProvider } from '@/contexts/sidebar-context'
import { AuthProvider } from '@/contexts/auth-context'
import { DocksProvider } from '@/contexts/docks-context'
import { AssistantSessionProvider } from '@/contexts/assistant-session-context'
import { ThemePreferenceProvider } from '@/contexts/theme-preference-context'
import { AppRouter } from '@/components/router/app-router'
import { ActivityTracker } from '@/components/activity-tracker'
import { Toaster } from '@/components/ui/sonner'
import { TestSiteLabel } from '@/components/test-site-label'
import { useEffect } from 'react'
import { initGTM } from '@/utils/analytics'

// Get basename from environment (for deployment) or use empty string for development
const basename = import.meta.env.VITE_BASENAME || ''

function App() {
    // Initialize GTM on app load
    useEffect(() => {
        initGTM();
    }, []);

    return (
        <div className="font-sans antialiased" style={{ fontFamily: 'var(--font-inter)' }}>
            <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
                <AuthProvider>
                    <ThemePreferenceProvider>
                        <SidebarConfigProvider>
                            <DocksProvider>
                                <AssistantSessionProvider>
                                    <Router basename={basename}>
                                        <ActivityTracker />
                                        <AppRouter />
                                    </Router>
                                </AssistantSessionProvider>
                            </DocksProvider>
                            <Toaster />
                            <TestSiteLabel />
                        </SidebarConfigProvider>
                    </ThemePreferenceProvider>
                </AuthProvider>
            </ThemeProvider>
        </div>
    )
}

export default App