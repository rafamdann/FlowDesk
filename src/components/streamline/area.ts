import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'

/**
 * '/admin' or '/employee': which side of the app the Streamline and Social
 * pages are open on (the owner's, or an employee's the owner gave them to).
 */
export const useArea = () => (useLocation().pathname.startsWith('/employee') ? '/employee' : '/admin')

/** The Social tab's actions: the owner, or an employee the owner gave it to. */
export const useSocialAccess = () => useAuthStore((s) => s.currentUser?.role === 'admin' || !!s.currentUser?.canSocial)
