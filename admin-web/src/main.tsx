import React from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider, App as AntdApp } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './store'
import './styles.css'

dayjs.locale('zh-cn')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: { colorPrimary: '#10B981', borderRadius: 8, colorBgLayout: '#F4F6F8' },
        components: { Layout: { siderBg: '#0F172A', triggerBg: '#1E293B' }, Menu: { darkItemSelectedBg: '#10B981' } }
      }}
    >
      <AntdApp>
        <AuthProvider>
          <BrowserRouter basename='/console'>
            <App />
          </BrowserRouter>
        </AuthProvider>
      </AntdApp>
    </ConfigProvider>
  </React.StrictMode>
)
