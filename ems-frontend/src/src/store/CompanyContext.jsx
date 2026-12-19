import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../services/api';
import { socket } from '../services/socket';
import useAuthStore from './authStore';
import { companies as companiesConfigMap } from '../data/companyConfig';

const companiesConfig = Object.values(companiesConfigMap);

const CompanyContext = createContext();

export const useCompany = () => useContext(CompanyContext);

export const CompanyProvider = ({ children }) => {
    const [companies, setCompanies] = useState(companiesConfig);
    const [selectedCompany, setSelectedCompany] = useState(null);
    const [loading, setLoading] = useState(false);
    const { token, isAuthenticated } = useAuthStore();

    const fetchCompanies = async () => {
        // Only skip if SSO handler is currently processing authentication
        if (typeof window !== 'undefined') {
            const path = window.location.pathname.toLowerCase();
            if ((path.startsWith('/auth/sso') || path.startsWith('/sso')) && !isAuthenticated) {
                return;
            }
        }

        try {
            const response = await api.get('/companies', { timeout: 8000 });
            const rawCompanies = Array.isArray(response.data) ? response.data : (response.data?.data || []);
            if (Array.isArray(rawCompanies) && rawCompanies.length > 0) {
                const enrichedCompanies = rawCompanies.map(c => {
                    const fallback = Object.values(companiesConfigMap).find(sc => 
                        sc.name.toLowerCase() === (c.name || '').toLowerCase()
                    ) || companiesConfigMap.smgroups;
                    return {
                        ...c,
                        bankDetails: (c.bankDetails && c.bankDetails.accountNumber) ? c.bankDetails : fallback.bankDetails
                    };
                });
                setCompanies(enrichedCompanies);
                setSelectedCompany(prevSelected => {
                    if (prevSelected) {
                        const matched = enrichedCompanies.find(c => 
                            (c._id && prevSelected._id && c._id === prevSelected._id) || 
                            (c.id && prevSelected.id && c.id === prevSelected.id) ||
                            (c.name && prevSelected.name && c.name.toLowerCase() === prevSelected.name.toLowerCase())
                        );
                        if (!matched) return null;
                        // If properties haven't changed, preserve the same object reference to stop re-render cascades
                        const isSame = (matched._id === prevSelected._id || matched.id === prevSelected.id) &&
                            matched.name === prevSelected.name &&
                            JSON.stringify(matched.bankDetails || {}) === JSON.stringify(prevSelected.bankDetails || {});
                        return isSame ? prevSelected : matched;
                    }
                    return null;
                });
            } else {
                setCompanies(companiesConfig);
            }
        } catch (error) {
            // Silently fallback to static config if endpoint is unavailable
            setCompanies(companiesConfig);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCompanies();

        // Listen for real-time company updates from admin
        const handleCompanyUpdate = () => {
            fetchCompanies();
        };

        socket.on('company_updated', handleCompanyUpdate);
        socket.on('company_created', handleCompanyUpdate);
        socket.on('company_deleted', handleCompanyUpdate);

        return () => {
            socket.off('company_updated', handleCompanyUpdate);
            socket.off('company_created', handleCompanyUpdate);
            socket.off('company_deleted', handleCompanyUpdate);
        };
    }, [isAuthenticated, token]);

    const changeCompany = (companyId) => {
        if (!companyId || companyId === 'all') {
            setSelectedCompany(null);
            return;
        }
        const comp = companies.find(c => 
            c._id === companyId || 
            c.id === companyId || 
            c.name === companyId ||
            (c.name && String(companyId).toLowerCase() === c.name.toLowerCase())
        );
        if (comp) {
            setSelectedCompany(comp);
        }
    };

    return (
        <CompanyContext.Provider value={{ companies, selectedCompany, changeCompany, fetchCompanies, loading }}>
            {children}
        </CompanyContext.Provider>
    );
};

