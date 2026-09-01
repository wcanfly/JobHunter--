import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import MainLayout from './layouts/MainLayout'
import Home from './pages/Home'
import Resumes from './pages/Resumes'
import Applications from './pages/Applications'
import Match from './pages/Match'
import Interviews from './pages/Interviews'
import Records from './pages/Records'
import Learning from './pages/Learning'
import OfferRating from './pages/OfferRating'
import MockInterview from './pages/MockInterview'
import InterviewReport from './pages/InterviewReport'

function App(): JSX.Element {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#2f54eb',
          borderRadius: 8
        }
      }}
    >
      <HashRouter>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/resumes" element={<Resumes />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/match" element={<Match />} />
            <Route path="/interviews" element={<Interviews />} />
            <Route path="/records" element={<Records />} />
            <Route path="/mock-interview" element={<MockInterview />} />
            <Route path="/mock-interview-report" element={<InterviewReport />} />
            <Route path="/learning" element={<Learning />} />
            <Route path="/offer" element={<OfferRating />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </ConfigProvider>
  )
}

export default App
