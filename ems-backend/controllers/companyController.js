import Company from '../models/Company.js';

/**
 * @desc Get all 9 companies
 * @route GET /api/companies
 */
export const getCompanies = async (req, res) => {
  try {
    const companies = await Company.find({}).sort({ isDefault: -1, createdAt: 1 }).lean();
    if (req.query.paginated === 'true') {
      return res.json({ success: true, data: companies });
    }
    res.json(companies);
  } catch (error) {
    console.error('getCompanies error:', error);
    res.status(500).json({ message: 'Error retrieving companies', error: error.message });
  }
};

/**
 * @desc Get single company
 * @route GET /api/companies/:id
 */
export const getCompanyById = async (req, res) => {
  try {
    const { id } = req.params;
    const company = await Company.findById(id).lean();
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }
    res.json({ success: true, data: company });
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving company', error: error.message });
  }
};

/**
 * @desc Create company
 * @route POST /api/companies
 */
export const createCompany = async (req, res) => {
  try {
    const { name, logo, address, gst, phone, email, bankDetails, signature, themeColor, defaultHsn, isDefault } = req.body;
    
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Company name is required' });
    }

    if (isDefault) {
      await Company.updateMany({}, { isDefault: false });
    }

    const company = new Company({
      name: name.trim(),
      logo: logo || '',
      address: address || '',
      gst: gst || '',
      phone: phone || '',
      email: email || '',
      bankDetails: bankDetails || {},
      signature: signature || '',
      themeColor: themeColor || '#d60000',
      defaultHsn: defaultHsn || '7321',
      isDefault: Boolean(isDefault)
    });

    await company.save();

    res.status(201).json({ success: true, message: 'Company created successfully', data: company });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Company with this name already exists' });
    }
    res.status(500).json({ message: 'Error creating company', error: error.message });
  }
};

/**
 * @desc Update company
 * @route PUT /api/companies/:id
 */
export const updateCompany = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };

    if (updateData.isDefault) {
      await Company.updateMany({ _id: { $ne: id } }, { isDefault: false });
    }

    const company = await Company.findByIdAndUpdate(id, { $set: updateData }, { new: true, runValidators: true });
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    res.json({ success: true, message: 'Company updated successfully', data: company });
  } catch (error) {
    res.status(500).json({ message: 'Error updating company', error: error.message });
  }
};

/**
 * @desc Delete company
 * @route DELETE /api/companies/:id
 */
export const deleteCompany = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Company.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Company not found' });
    }
    res.json({ success: true, message: 'Company deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting company', error: error.message });
  }
};
