import { create } from 'zustand';

// Helper to get initial state from EMS authentication session
const getInitialAuth = () => {
  if (typeof window === 'undefined') {
    return { user: null, token: null, isAuthenticated: false };
  }
  try {
    const raw = localStorage.getItem('userInfo');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.token || parsed._id)) {
        return {
          user: parsed,
          token: parsed.token || '',
          isAuthenticated: true
        };
      }
    }
  } catch (e) {
    // ignore
  }
  return { user: null, token: null, isAuthenticated: false };
};

const initial = getInitialAuth();

const useAuthStore = create((set) => ({
  user: initial.user,
  token: initial.token,
  isAuthenticated: initial.isAuthenticated,

  login: (userData, token) => {
    set({ user: userData, token, isAuthenticated: true });
    if (typeof window !== 'undefined') {
      localStorage.setItem('userInfo', JSON.stringify({ ...userData, token }));
    }
  },

  logout: () => {
    set({ user: null, token: null, isAuthenticated: false });
    if (typeof window !== 'undefined') {
      localStorage.removeItem('userInfo');
    }
  },

  updateUser: (data) => set((state) => {
    const updated = { ...state.user, ...data };
    if (typeof window !== 'undefined') {
      localStorage.setItem('userInfo', JSON.stringify(updated));
    }
    return { user: updated };
  }),

  // Sync with EMS localStorage directly
  syncFromStorage: () => {
    const auth = getInitialAuth();
    set(auth);
  }
}));

// Listen for cross-tab or local storage changes
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'userInfo') {
      useAuthStore.getState().syncFromStorage();
    }
  });
}

export default useAuthStore;
