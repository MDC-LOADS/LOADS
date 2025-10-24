import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Layout, Menu, theme, Button } from 'antd'
import SqlConsole from './pages/SqlConsole'
import Home from './pages/Home'
import NodeInfoPage from './pages/NodeInfo'
import ResourceMonitorPage from './pages/ResourceMonitor'
import CoExecutionPage from './pages/CoExecution'
import { NodeProvider } from './context/NodeContext'
import { useLocation } from 'react-router-dom'
import logo from './assets/logo.png'
import './index.css'
import { LangProvider, useI18n } from './context/LangContext'

const queryClient = new QueryClient()

function AppShell() {
  const { token: { colorBgContainer } } = theme.useToken()
  const { lang, toggleLang, t } = useI18n()
  const items = React.useMemo(() => ([
    { key: 'home', label: <Link to="/">{t('首页', 'Home')}</Link> },
    { key: 'nodes', label: <Link to="/nodes">{t('节点信息', 'Node Info')}</Link> },
    { key: 'monitor', label: <Link to="/monitor">{t('资源监控', 'Resource Monitor')}</Link> },
    { key: 'coexec', label: <Link to="/coexec">{t('协同执行', 'Co-Execution')}</Link> },
    { key: 'sql', label: <Link to="/sql">{t('SQL 工作台', 'SQL Studio')}</Link> },
  ]), [t])

  const location = useLocation()
  const pathname = location.pathname || '/'
  const selectedKey = pathname === '/' ? 'home'
    : pathname.startsWith('/nodes') ? 'nodes'
    : pathname.startsWith('/monitor') ? 'monitor'
    : pathname.startsWith('/coexec') ? 'coexec'
    : pathname.startsWith('/sql') ? 'sql'
    : 'home'

  const [logged, setLogged] = React.useState<boolean>(() => {
    try { return !!localStorage.getItem('ced-client-config') } catch { return false }
  })

  React.useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ced-client-config') setLogged(!!e.newValue)
    }
    const onCustom = () => setLogged(!!localStorage.getItem('ced-client-config'))
    window.addEventListener('storage', onStorage)
    window.addEventListener('ced-login-updated' as any, onCustom)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('ced-login-updated' as any, onCustom)
    }
  }, [])

  return (
    <Layout style={{ minHeight: '100%' }}>
      <Layout.Header className="topbar" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Link to="/" className="brand-link font-bold mr-8" aria-label="CED DB Loads 首页">
          <img src={logo} alt="CED DB Loads" className="brand-logo" />
        </Link>
        <Menu className="top-menu" theme="light" mode="horizontal" items={items} selectedKeys={[selectedKey]} style={{ marginLeft: 'auto' }} />
        <Button className="lang-toggle-btn" onClick={toggleLang} type="text">
          {lang === 'zh' ? '中文' : 'English'}
        </Button>
      </Layout.Header>
      <Layout.Content style={{ padding: '16px', background: colorBgContainer }}>
        <div className="max-w-[1400px] mx-auto">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/nodes" element={<NodeInfoPage />} />
            <Route path="/monitor" element={<ResourceMonitorPage />} />
            <Route path="/coexec" element={<CoExecutionPage />} />
            <Route path="/sql" element={<SqlConsole />} />
          </Routes>
        </div>
      </Layout.Content>
    </Layout>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <LangProvider>
        <NodeProvider>
          <BrowserRouter>
            <AppShell />
          </BrowserRouter>
        </NodeProvider>
      </LangProvider>
    </QueryClientProvider>
  </React.StrictMode>,
)
