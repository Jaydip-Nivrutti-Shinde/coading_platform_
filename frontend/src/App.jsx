import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import './App.css';
import './styles/arena.css';
import './styles/experience.css';
import ProfilePage from './pages/ProfilePage';
import ContestsPage, {
  ContestDetail,
  CreateContest,
} from './pages/ContestsPage';
import { Routes, Route, Navigate, useLocation } from 'react-router';
import axiosClient from './utils/axiosClient';
import { setExamSession } from './authSlice';
import NotificationsPage from './pages/NotificationsPage';
import SubscriptionPage, { AdminSubscriptions } from './pages/SubscriptionPage';
const GamesPage = lazy(() => import('./pages/GamesPage'));
const GamePlayer = lazy(() => import('./pages/GamePlayer'));
import SignUp from './pages/SignUp';
import Login from './pages/Login';
import HomePage from './pages/HomePage';
import { checkAuth } from './authSlice';
import { useDispatch, useSelector } from 'react-redux';
const ProblemPage = lazy(() => import('./pages/ProblemPage'));
import Admin from './pages/Admin';
import AdminPanel from './components/AdminPanel';
import AdminDelete from './components/AdminDelete';
import AdminVideo from './components/AdminVideo';
import AdminUpdate from './components/AdminUpdate';
import AdminUpload from './components/AdminUpload';

function App() {
  const { isAuthenticated, user, loading, exam } = useSelector(
    (state) => state.auth,
  );
  const dispatch = useDispatch();
  const location = useLocation();
  const [examCheckedPath, setExamCheckedPath] = useState('');
  const checkingExpiredSession = useRef(false);
  const inExam = !!(exam && new Date(exam.endsAt) > new Date());
  useEffect(() => {
    if (!isAuthenticated) {
      dispatch(setExamSession(null));
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        const { data } = await axiosClient.get('/account/exam');
        if (active) {
          dispatch(setExamSession(data.contest));
          setExamCheckedPath(location.pathname);
        }
      } catch {
        /* API guards continue enforcing contest restrictions. */
      }
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isAuthenticated, dispatch, location.pathname]);
  useEffect(() => {
    dispatch(checkAuth());
  }, [dispatch]);
  useEffect(() => {
    const onExpiredSession = () => {
      if (checkingExpiredSession.current) return;
      checkingExpiredSession.current = true;
      dispatch(checkAuth()).finally(() => {
        checkingExpiredSession.current = false;
      });
    };
    window.addEventListener('arena:session-expired', onExpiredSession);
    return () => window.removeEventListener('arena:session-expired', onExpiredSession);
  }, [dispatch]);

  if (loading)
    return (
      <div role="status" className="p-8">
        Checking your session...
      </div>
    );
  if (
    inExam &&
    examCheckedPath === location.pathname &&
    !location.pathname.startsWith('/problem/') &&
    location.pathname !== `/contests/${exam._id}`
  )
    return <Navigate to={`/contests/${exam._id}`} replace />;

  return (
    <>
      <Suspense
        fallback={
          <div className="arena-app p-8" role="status">
            Loading workspace…
          </div>
        }
      >
        <Routes>
          <Route
            path="/notifications"
            element={
              isAuthenticated ? <NotificationsPage /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/subscription"
            element={
              isAuthenticated ? <SubscriptionPage /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/admin/subscriptions"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminSubscriptions />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/games"
            element={isAuthenticated ? <GamesPage /> : <Navigate to="/login" />}
          />
          <Route
            path="/games/:gameId"
            element={
              isAuthenticated ? <GamePlayer /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/profile"
            element={
              isAuthenticated ? <ProfilePage /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/profile/:userId"
            element={
              isAuthenticated ? <ProfilePage /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/contests"
            element={
              isAuthenticated ? <ContestsPage /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/contests/:contestId"
            element={
              isAuthenticated ? <ContestDetail /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/admin/contests/new"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <CreateContest />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/"
            element={isAuthenticated ? <HomePage /> : <Navigate to="/signup" />}
          />
          <Route
            path="/login"
            element={isAuthenticated ? <Navigate to="/" /> : <Login />}
          />
          <Route
            path="/signup"
            element={isAuthenticated ? <Navigate to="/" /> : <SignUp />}
          />
          <Route
            path="/admin"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <Admin />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/admin/create"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminPanel key="create" />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/admin/update"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminUpdate />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/admin/update/:problemId"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminPanel key="edit" />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/admin/delete"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminDelete />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/problem/:problemId"
            element={
              isAuthenticated ? <ProblemPage /> : <Navigate to="/login" />
            }
          />
          <Route
            path="/admin/video"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminVideo />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route
            path="/admin/upload/:problemId"
            element={
              isAuthenticated && user?.role === 'admin' ? (
                <AdminUpload />
              ) : (
                <Navigate to="/" />
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>

    </>
  );
}

export default App;
