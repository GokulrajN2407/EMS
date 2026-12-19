import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Plus, Folder, Trash2, Edit2, Loader2, Search, X, Package, Tag, Laptop, Flame, ShieldCheck, FileText } from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import useAuthStore from '../../store/authStore';
import { useCompany } from '../../store/CompanyContext';

const CategoryManagement = () => {
  const { user } = useAuthStore();
  const { selectedCompany } = useCompany();
  const canManage = Boolean(user && (user.role?.toLowerCase() === 'admin' || user.role?.toLowerCase().includes('inventory')));
  const isAdmin = user?.role?.toLowerCase() === 'admin';
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryTypeFilter, setCategoryTypeFilter] = useState('all'); // 'all', 'office_asset', 'commercial', 'billing'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState('office_asset');
  const [description, setDescription] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [currentId, setCurrentId] = useState(null);

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const compId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : null;
      const url = compId ? `/categories?companyId=${compId}` : '/categories';
      const res = await api.get(url);
      setCategories(res.data || []);
    } catch {
      console.error('Failed to load categories');
      toast.error('Failed to load categories');
    } finally {
      setLoading(false);
    }
  };

  const selectedCompanyId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : 'all';

  useEffect(() => {
    fetchCategories();
  }, [selectedCompanyId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const compId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : null;
      const payload = {
        name,
        type,
        description,
        companyId: compId || undefined
      };
      if (isEditing) {
        await api.put(`/categories/${currentId}`, payload);
        toast.success('Category updated successfully');
      } else {
        await api.post('/categories', payload);
        toast.success('Category added successfully');
      }
      setIsModalOpen(false);
      setName('');
      setType('office_asset');
      setDescription('');
      setIsEditing(false);
      setCurrentId(null);
      fetchCategories();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (cat) => {
    setName(cat.name);
    setType(cat.type || 'office_asset');
    setDescription(cat.description || '');
    setCurrentId(cat._id);
    setIsEditing(true);
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this category?')) return;
    try {
      await api.delete(`/categories/${id}`);
      toast.success('Category deleted');
      fetchCategories();
    } catch {
      toast.error('Failed to delete category');
    }
  };

  // Identify category nature
  const isOfficeCategory = (cat) => {
    const n = (cat.name || '').toLowerCase();
    const t = (cat.type || '').toLowerCase();
    return t === 'office_asset' || 
      n.includes('laptop') || 
      n.includes('computer') || 
      n.includes('monitor') || 
      n.includes('mouse') || 
      n.includes('keyboard') || 
      n.includes('chair') || 
      n.includes('furniture') || 
      n.includes('fan') || 
      n.includes('printer');
  };

  const isCommercialCategory = (cat) => {
    const n = (cat.name || '').toLowerCase();
    const t = (cat.type || '').toLowerCase();
    return t === 'commercial' || n.includes('stove');
  };

  // Group counts
  const counts = useMemo(() => {
    let officeCount = 0;
    let commercialCount = 0;
    let billingCount = 0;

    categories.forEach(c => {
      if (isOfficeCategory(c)) officeCount++;
      else if (isCommercialCategory(c)) commercialCount++;
      else billingCount++;
    });

    return { officeCount, commercialCount, billingCount };
  }, [categories]);

  const filteredCategories = useMemo(() => {
    return categories.filter(c => {
      const isOffice = isOfficeCategory(c);
      const isCommercial = isCommercialCategory(c);
      const isBilling = !isOffice && !isCommercial;

      let matchesType = true;
      if (categoryTypeFilter === 'office_asset') matchesType = isOffice;
      else if (categoryTypeFilter === 'commercial') matchesType = isCommercial;
      else if (categoryTypeFilter === 'billing') matchesType = isBilling;

      const matchesSearch = !searchQuery.trim() || (
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.type && c.type.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase()))
      );

      return matchesType && matchesSearch;
    }).sort((a, b) => {
      // Prioritize Office Equipment and Commercial Stoves over legacy auto-created billing tags
      const getPriority = (c) => {
        if (isOfficeCategory(c)) return 1;
        if (isCommercialCategory(c)) return 2;
        return 3;
      };
      return getPriority(a) - getPriority(b);
    });
  }, [categories, searchQuery, categoryTypeFilter]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center space-x-2 text-slate-500 text-xs font-semibold mb-0.5">
            <Tag size={14} className="text-indigo-600" />
            <span>Product &amp; Inventory Organization</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Category Manager</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Organized classifications for <strong className="text-indigo-900">Office Assets (Laptops, Monitors, Chairs, Fans)</strong> and <strong className="text-orange-900">Rocket Stoves</strong>.
          </p>
        </div>

        <button
          onClick={() => {
            setIsEditing(false);
            setName('');
            setType('office_asset');
            setDescription('');
            setIsModalOpen(true);
          }}
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center shadow-sm transition-all self-start sm:self-auto gap-2"
        >
          <Plus size={16} />
          <span>Add Category</span>
        </button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
        
        {/* Category Classification Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold text-slate-600">
            <button
              onClick={() => setCategoryTypeFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                categoryTypeFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              All Categories ({categories.length})
            </button>
            <button
              onClick={() => setCategoryTypeFilter('office_asset')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                categoryTypeFilter === 'office_asset' ? 'bg-indigo-600 text-white shadow-xs' : 'hover:text-indigo-600'
              }`}
            >
              <Laptop size={13} />
              <span>Office Assets &amp; Equipment ({counts.officeCount})</span>
            </button>
            <button
              onClick={() => setCategoryTypeFilter('commercial')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                categoryTypeFilter === 'commercial' ? 'bg-orange-600 text-white shadow-xs' : 'hover:text-orange-600'
              }`}
            >
              <Flame size={13} />
              <span>Commercial Stoves ({counts.commercialCount})</span>
            </button>
            <button
              onClick={() => setCategoryTypeFilter('billing')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                categoryTypeFilter === 'billing' ? 'bg-slate-700 text-white shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              <FileText size={13} />
              <span>General &amp; Others ({counts.billingCount})</span>
            </button>
          </div>

          <div className="text-xs font-semibold text-slate-500">
            Showing <strong className="text-slate-900">{filteredCategories.length}</strong> of {categories.length}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-80">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search categories (e.g. Laptops, Monitors, Chairs)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Category Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={isEditing ? "Edit Category" : "Add New Category"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">Category Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm font-semibold"
              placeholder="e.g. Laptops & Computers, Computer Monitors, Office Furniture"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">Category Classification</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm font-semibold"
            >
              <option value="office_asset">Office Equipment &amp; Assets (Office Purpose Only)</option>
              <option value="commercial">Commercial Product (Rocket Stoves Sales)</option>
              <option value="general">General / Material</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">Description (Optional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 text-xs text-slate-700"
              placeholder="Brief description of items under this category..."
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold shadow-md shadow-indigo-600/20 hover:bg-indigo-500 transition-all disabled:opacity-50 text-xs uppercase tracking-wider"
          >
            {submitting ? 'Saving...' : isEditing ? 'Update Category' : 'Create Category'}
          </button>
        </form>
      </Modal>

      {/* Categories Grid */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 size={32} className="animate-spin text-indigo-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-600">Loading categories...</p>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
            <Folder size={32} />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Categories Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
            {searchQuery 
              ? `No categories match "${searchQuery}". Try a different keyword.`
              : 'No categories in this group. Click below to add one.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredCategories.map((cat) => {
            const isOffice = isOfficeCategory(cat);
            const isCommercial = isCommercialCategory(cat);

            return (
              <div 
                key={cat._id} 
                className={`bg-white p-5 rounded-2xl border shadow-xs hover:shadow-sm transition-all flex flex-col justify-between ${
                  isOffice 
                    ? 'border-indigo-200 hover:border-indigo-400' 
                    : isCommercial 
                      ? 'border-orange-200 hover:border-orange-400'
                      : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className={`p-2.5 rounded-xl ${
                      isOffice 
                        ? 'bg-indigo-50 text-indigo-600' 
                        : isCommercial 
                          ? 'bg-orange-50 text-orange-600' 
                          : 'bg-slate-100 text-slate-600'
                    }`}>
                      {isOffice ? <Laptop size={20} /> : isCommercial ? <Flame size={20} /> : <Folder size={20} />}
                    </div>

                    <div className="flex items-center space-x-1">
                      <button 
                        onClick={() => handleEdit(cat)} 
                        className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-slate-50 transition-colors" 
                        title="Edit"
                      >
                        <Edit2 size={15} />
                      </button>
                      {canManage && (
                        <button 
                          onClick={() => handleDelete(cat._id)} 
                          className="text-slate-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-slate-50 transition-colors" 
                          title="Delete Category"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3">
                    <h3 className="font-extrabold text-slate-900 text-sm leading-snug">{cat.name}</h3>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                      {cat.description || (isOffice ? 'Internal office asset & hardware tracking' : isCommercial ? 'Commercial sales product' : 'EMS inventory category')}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                    isOffice 
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' 
                      : isCommercial 
                        ? 'bg-orange-50 text-orange-700 border border-orange-200' 
                        : 'bg-slate-100 text-slate-600'
                  }`}>
                    {isOffice ? 'Office Asset' : isCommercial ? 'Commercial Stove' : 'General'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

    </motion.div>
  );
};

export default CategoryManagement;
