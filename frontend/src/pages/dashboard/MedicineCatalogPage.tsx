import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Pencil, Trash2, BookOpen, Tag, X } from 'lucide-react'
import toast from 'react-hot-toast'
import medicineService from '@/api/medicines'
import { getApiErrorMessage, cn } from '@/utils'
import type { Medicine, Category, DosageForm } from '@/types'

const DOSAGE_FORMS: DosageForm[] = [
  'tablet', 'capsule', 'syrup', 'injection', 'cream',
  'drops', 'suppository', 'patch', 'inhaler', 'other',
]

export function MedicineCatalogPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'medicines' | 'categories'>('medicines')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [dosageFilter, setDosageFilter] = useState('')
  const [page, setPage] = useState(1)

  const [medModalOpen, setMedModalOpen] = useState(false)
  const [editingMed, setEditingMed] = useState<Medicine | null>(null)
  const [medForm, setMedForm] = useState({
    generic_name: '',
    brand_name: '',
    strength: '',
    dosage_form: 'tablet' as DosageForm,
    category: '',
    unit_of_measure: 'unit',
    description: '',
    requires_prescription: false,
  })

  const [catModalOpen, setCatModalOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<Category | null>(null)
  const [catForm, setCatForm] = useState({ name: '', description: '' })

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories-admin'],
    queryFn: () => medicineService.listCategories({ page_size: 200 }),
    select: (r) => r.data,
  })

  const { data: medicinesRes, isLoading } = useQuery({
    queryKey: ['medicines-admin', search, categoryFilter, dosageFilter, page],
    queryFn: () => medicineService.list({
      search: search || undefined,
      category: categoryFilter || undefined,
      dosage_form: dosageFilter || undefined,
      page,
    }),
    select: (r) => r.data,
  })

  const saveMedMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...medForm,
        category: (medForm.category || null) as unknown as Category | null,
      }
      if (editingMed) {
        return medicineService.update(editingMed.id, payload)
      }
      return medicineService.create(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medicines-admin'] })
      toast.success(editingMed ? 'Medicine updated' : 'Medicine added to catalog')
      setMedModalOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const deleteMedMutation = useMutation({
    mutationFn: (id: string) => medicineService.deactivate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medicines-admin'] })
      toast.success('Medicine deactivated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const saveCatMutation = useMutation({
    mutationFn: () => editingCat
      ? medicineService.updateCategory(editingCat.id, catForm)
      : medicineService.createCategory(catForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories-admin'] })
      toast.success(editingCat ? 'Category updated' : 'Category created')
      setCatModalOpen(false)
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const deleteCatMutation = useMutation({
    mutationFn: (id: string) => medicineService.deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories-admin'] })
      toast.success('Category deactivated')
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const openNewMed = () => {
    setEditingMed(null)
    setMedForm({
      generic_name: '', brand_name: '', strength: '', dosage_form: 'tablet',
      category: '', unit_of_measure: 'unit', description: '', requires_prescription: false,
    })
    setMedModalOpen(true)
  }

  const openEditMed = async (medId: string) => {
    try {
      const { data } = await medicineService.get(medId)
      setEditingMed(data)
      setMedForm({
        generic_name: data.generic_name,
        brand_name: data.brand_name || '',
        strength: data.strength,
        dosage_form: data.dosage_form,
        category: (data.category as unknown as string) || '',
        unit_of_measure: data.unit_of_measure || 'unit',
        description: data.description || '',
        requires_prescription: data.requires_prescription,
      })
      setMedModalOpen(true)
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Master Medicine Catalog</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage standardized medicines, dosage forms, and categories across the network</p>
        </div>
        {tab === 'medicines' ? (
          <button onClick={openNewMed} className="btn-primary gap-2">
            <Plus className="h-4 w-4" /> Add Medicine
          </button>
        ) : (
          <button
            onClick={() => {
              setEditingCat(null)
              setCatForm({ name: '', description: '' })
              setCatModalOpen(true)
            }}
            className="btn-primary gap-2"
          >
            <Plus className="h-4 w-4" /> Add Category
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setTab('medicines')}
          className={cn(
            'px-4 py-2 text-sm font-medium border-b-2 -mb-px flex items-center gap-2',
            tab === 'medicines' ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500',
          )}
        >
          <BookOpen className="h-4 w-4" /> Medicines ({medicinesRes?.count ?? 0})
        </button>
        <button
          onClick={() => setTab('categories')}
          className={cn(
            'px-4 py-2 text-sm font-medium border-b-2 -mb-px flex items-center gap-2',
            tab === 'categories' ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500',
          )}
        >
          <Tag className="h-4 w-4" /> Categories ({categoriesRes?.count ?? 0})
        </button>
      </div>

      {tab === 'medicines' ? (
        <>
          <div className="card p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                className="input pl-9"
                placeholder="Search generic name, brand, or strength..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
            <select
              className="input sm:w-48"
              value={categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Categories</option>
              {categoriesRes?.results.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              className="input sm:w-44"
              value={dosageFilter}
              onChange={(e) => { setDosageFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Dosage Forms</option>
              {DOSAGE_FORMS.map((d) => <option key={d} value={d} className="capitalize">{d}</option>)}
            </select>
          </div>

          <div className="table-container">
            {isLoading ? (
              <div className="flex items-center justify-center h-48"><div className="spinner h-8 w-8" /></div>
            ) : !medicinesRes?.results.length ? (
              <div className="text-center py-16 text-slate-400">No medicines found</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Generic Name</th>
                    <th>Brand</th>
                    <th>Strength</th>
                    <th>Form</th>
                    <th>Category</th>
                    <th>Rx Required</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {medicinesRes.results.map((m) => (
                    <tr key={m.id}>
                      <td className="font-medium text-slate-900">{m.generic_name}</td>
                      <td className="text-slate-500">{m.brand_name || '—'}</td>
                      <td>{m.strength}</td>
                      <td className="capitalize">{m.dosage_form}</td>
                      <td>{(m as unknown as { category_name?: string }).category_name || 'Uncategorized'}</td>
                      <td>
                        <span className={cn(
                          'text-xs px-2 py-0.5 rounded-full font-medium',
                          m.requires_prescription ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600',
                        )}>
                          {m.requires_prescription ? 'Prescription' : 'OTC'}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button onClick={() => openEditMed(m.id)} className="btn-ghost p-1.5 text-slate-600" title="Edit">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Deactivate ${m.generic_name}?`)) deleteMedMutation.mutate(m.id)
                            }}
                            className="btn-ghost p-1.5 text-red-600"
                            title="Deactivate"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {medicinesRes && medicinesRes.total_pages > 1 && (
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>Page {medicinesRes.current_page} of {medicinesRes.total_pages}</span>
              <div className="flex gap-2">
                <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={!medicinesRes.previous} className="btn-secondary px-3 py-1.5 text-xs">Previous</button>
                <button onClick={() => setPage((p) => p + 1)} disabled={!medicinesRes.next} className="btn-secondary px-3 py-1.5 text-xs">Next</button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categoriesRes?.results.map((cat) => (
                <tr key={cat.id}>
                  <td className="font-medium text-slate-900">{cat.name}</td>
                  <td className="text-slate-500">{cat.description || '—'}</td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingCat(cat)
                          setCatForm({ name: cat.name, description: cat.description || '' })
                          setCatModalOpen(true)
                        }}
                        className="btn-ghost p-1.5 text-slate-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete category ${cat.name}?`)) deleteCatMutation.mutate(cat.id)
                        }}
                        className="btn-ghost p-1.5 text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {medModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{editingMed ? 'Edit Medicine' : 'Add Medicine'}</h2>
              <button onClick={() => setMedModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Generic Name *</label>
                <input className="input" value={medForm.generic_name} onChange={(e) => setMedForm({ ...medForm, generic_name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Brand Name</label>
                <input className="input" value={medForm.brand_name} onChange={(e) => setMedForm({ ...medForm, brand_name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Strength *</label>
                <input className="input" placeholder="500mg" value={medForm.strength} onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Dosage Form *</label>
                <select className="input" value={medForm.dosage_form} onChange={(e) => setMedForm({ ...medForm, dosage_form: e.target.value as DosageForm })}>
                  {DOSAGE_FORMS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select className="input" value={medForm.category} onChange={(e) => setMedForm({ ...medForm, category: e.target.value })}>
                  <option value="">Uncategorized</option>
                  {categoriesRes?.results.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit of Measure</label>
                <input className="input" value={medForm.unit_of_measure} onChange={(e) => setMedForm({ ...medForm, unit_of_measure: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea className="input h-20 py-2" value={medForm.description} onChange={(e) => setMedForm({ ...medForm, description: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={medForm.requires_prescription}
                onChange={(e) => setMedForm({ ...medForm, requires_prescription: e.target.checked })}
              />
              Requires prescription (Rx)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setMedModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={() => saveMedMutation.mutate()}
                disabled={saveMedMutation.isPending || !medForm.generic_name || !medForm.strength}
                className="btn-primary"
              >
                {saveMedMutation.isPending ? 'Saving...' : 'Save Medicine'}
              </button>
            </div>
          </div>
        </div>
      )}

      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{editingCat ? 'Edit Category' : 'Add Category'}</h2>
              <button onClick={() => setCatModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
              <input className="input" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea className="input h-20 py-2" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCatModalOpen(false)} className="btn-secondary">Cancel</button>
              <button onClick={() => saveCatMutation.mutate()} disabled={!catForm.name || saveCatMutation.isPending} className="btn-primary">
                Save Category
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
