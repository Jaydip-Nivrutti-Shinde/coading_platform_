import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router';

export default function AdminBackButton({ fallback = '/admin', className = '' }) {
  const navigate = useNavigate();

  const goBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(fallback);
  };

  return (
    <button type="button" onClick={goBack}
      className={`btn btn-ghost gap-2 ${className}`}>
      <ArrowLeft size={18} aria-hidden="true" />
      Back
    </button>
  );
}
