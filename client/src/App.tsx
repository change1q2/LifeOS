import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthProvider';
import { AuthPage } from './pages/AuthPage';
import { Sidebar, MobileMenuButton } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { LearningPage } from './pages/LearningPage';
import { TravelPage } from './pages/TravelPage';
import { GenericListPage } from './pages/GenericListPage';
import { MoodPage } from './pages/MoodPage';
import { GoalsPage } from './pages/GoalsPage';
import { HealthPage } from './pages/HealthPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { FinancePage } from './pages/FinancePage';
import { MilestonesPage } from './pages/MilestonesPage';
import { DownloadPage } from './pages/DownloadPage';
import { TasksPage } from './pages/TasksPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { TodayPage } from './pages/TodayPage';
import { BackupPage } from './pages/BackupPage';
import { QuickCapturePage } from './pages/QuickCapturePage';
import { TimelinePage } from './pages/TimelinePage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-900">
        <div className="text-white">加载中...</div>
      </div>
    );
  }
  return user ? children : <Navigate to="/login" />;
}

function Layout() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <MobileMenuButton onClick={() => setMobileSidebarOpen(true)} />
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />
      <main className="flex-1 overflow-y-auto px-4 pb-4 pt-14 sm:px-5 sm:pb-5 md:p-7">
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/capture" element={<QuickCapturePage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/learning" element={<LearningPage />} />
          <Route path="/travel" element={<TravelPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/mood" element={<MoodPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/milestones" element={<MilestonesPage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/backup" element={<BackupPage />} />
          <Route path="/download" element={<DownloadPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/resources" element={<GenericListPage module="resources" categoryConfig={{
            storageKey: 'lifeos_resource_categories',
            defaults: ['书籍', '工具', '文档', '视频', '文章', '网站', '其他'],
            fallbackCategory: '其他',
            icons: ['📚', '🛠️', '📄', '🎬', '📰', '🌐', '📦'],
            allIcon: '📁',
            moduleName: 'resources',
            dialogTitle: '管理资料分类',
            sectionTitle: '资料分类',
          }} />} />
          <Route path="/reviews" element={<GenericListPage module="reviews" categoryConfig={{
            storageKey: 'lifeos_review_categories',
            defaults: ['周复盘', '月复盘', '季度复盘', '年度复盘', '项目复盘'],
            fallbackCategory: '周复盘',
            icons: ['🗓️', '📅', '📈', '🎯', '🔍'],
            allIcon: '🔄',
            moduleName: 'reviews',
            dialogTitle: '管理复盘类型',
            sectionTitle: '复盘类型',
          }} />} />
          <Route path="/social" element={<GenericListPage module="social" />} />
          <Route path="/insights" element={<GenericListPage module="insights" categoryConfig={{
            storageKey: 'lifeos_insight_categories',
            defaults: ['学习', '旅行', '工作', '生活', '阅读', '对话', '反思', '其他'],
            fallbackCategory: '其他',
            icons: ['🎓', '✈️', '💼', '🏠', '📖', '💬', '🧠', '✨'],
            allIcon: '💡',
            moduleName: 'insights',
            dialogTitle: '管理感悟分类',
            sectionTitle: '感悟分类',
          }} />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route path="/*" element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}