import { useMovies } from '../context/MovieContext';
import { CheckCircle, Info, AlertCircle, X } from 'lucide-react';

const ICONS = {
  success: <CheckCircle size={15} style={{ color: 'var(--green)' }} />,
  info:    <Info size={15} style={{ color: 'var(--blue)' }} />,
  error:   <AlertCircle size={15} style={{ color: 'var(--accent)' }} />,
};

export default function ToastContainer() {
  const { toasts } = useMovies();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-container">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.type}`}>
          {ICONS[t.type] || ICONS.info}
          {t.message}
        </div>
      ))}
    </div>
  );
}
