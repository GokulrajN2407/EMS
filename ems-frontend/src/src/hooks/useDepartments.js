import { useState, useEffect, useCallback } from 'react';
import API from '../services/api';

const DEFAULT_DEPTS = [
  { _id: '1', name: 'COI (Center Of Information)', description: 'Center of Information & Operations', color: '#DC2C2B', employeeCount: 0 },
  { _id: '2', name: 'Sales And Marketing', description: 'Sales outreach and marketing campaigns', color: '#2563EB', employeeCount: 0 },
  { _id: '3', name: 'Software Development', description: 'Software engineering and technology solutions', color: '#10B981', employeeCount: 0 }
];

export const useDepartments = () => {
  const [departments, setDepartments] = useState(DEFAULT_DEPTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDepartments = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await API.get('/departments');
      if (Array.isArray(data) && data.length > 0) {
        setDepartments(data);
      }
      setError(null);
    } catch (err) {
      console.warn('Failed to fetch departments from server, using fallback:', err.message);
      // Keep existing/default departments if request fails
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const departmentNames = departments.map(d => typeof d === 'string' ? d : d.name);

  return {
    departments,
    departmentNames,
    loading,
    error,
    refreshDepartments: fetchDepartments
  };
};

export default useDepartments;
