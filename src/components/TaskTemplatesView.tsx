import React, { useState } from 'react';
import {
  Building2,
  Check,
  CopyPlus,
  Edit2,
  ListPlus,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  addStarterTaskTemplates,
  createTaskTemplate,
  deleteTaskTemplate,
  updateTaskTemplate,
} from '../services/firestoreService';
import {
  SCHEMA_LIMITS,
  StandardBranchTask,
  TASK_CATEGORIES,
  TaskTemplate,
} from '../types';
import { formatDurationNepali, toNepaliDigits } from '../utils/nepaliCalendar';

interface TaskTemplatesViewProps {
  userId: string;
  department: string;
  templates: TaskTemplate[];
  standardTasks: StandardBranchTask[];
  loading: boolean;
}

export const TaskTemplatesView: React.FC<TaskTemplatesViewProps> = ({
  userId,
  department,
  templates,
  standardTasks,
  loading,
}) => {
  const [taskTitle, setTaskTitle] = useState('');
  const [category, setCategory] = useState<string>(TASK_CATEGORIES[0]);
  const [saving, setSaving] = useState(false);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(TASK_CATEGORIES[0]);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!taskTitle.trim()) {
      setError('कृपया कार्यको शीर्षक लेख्नुहोस्।');
      return;
    }
    setSaving(true);
    try {
      await createTaskTemplate(userId, taskTitle, category);
      setTaskTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'कार्य थप्न सकिएन।');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStarters = async () => {
    setError(null);
    setSaving(true);
    try {
      await addStarterTaskTemplates(userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'नमूना सूची थप्न सकिएन।');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyStandardTask = async (std: StandardBranchTask) => {
    setError(null);
    setCopyingId(std.id);
    try {
      await createTaskTemplate(userId, std.taskTitle, std.category);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'प्रतिलिपि गर्न सकिएन।');
    } finally {
      setCopyingId(null);
    }
  };

  const startEdit = (tpl: TaskTemplate) => {
    setEditingId(tpl.id);
    setEditTitle(tpl.taskTitle);
    setEditCategory(tpl.category);
  };

  const handleSaveEdit = async (templateId: string) => {
    setError(null);
    if (!editTitle.trim()) {
      setError('कार्यको शीर्षक खाली हुनुहुँदैन।');
      return;
    }
    try {
      await updateTaskTemplate(templateId, editTitle, editCategory);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अद्यावधिक गर्न सकिएन।');
    }
  };

  const handleDelete = async (templateId: string) => {
    setError(null);
    try {
      await deleteTaskTemplate(templateId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'हटाउन सकिएन।');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">दैनिक कार्य सूची (Master Task List)</h2>
          <p className="mt-1 text-sm text-slate-600">
            प्रशासन/शाखा प्रमुखले तोकेको नमूना कार्यसूची तथा तपाईंको व्यक्तिगत नियमित कार्य यहाँ
            व्यवस्थापन गर्नुहोस्।
          </p>
        </div>
        {templates.length === 0 && !loading && (
          <button
            type="button"
            disabled={saving}
            onClick={handleAddStarters}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            नमूना कार्य सूची थप्नुहोस्
          </button>
        )}
      </div>

      {/* Standard Branch / Org-Wide Tasks */}
      {standardTasks.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1e3a8a]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  केन्द्रीय तथा शाखा नमूना कार्यसूची ({toNepaliDigits(standardTasks.length)})
                </h3>
                <p className="text-xs text-slate-500">
                  {department} · दैनिक कार्य सम्पादन फारममा स्वतः उपलब्ध हुन्छ
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {standardTasks.map((std, idx) => {
              const alreadyCopied = templates.some(
                (t) => t.taskTitle.trim().toLowerCase() === std.taskTitle.trim().toLowerCase()
              );
              return (
                <div
                  key={std.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      <span className="tabular-nums text-slate-400 mr-2">
                        {toNepaliDigits(idx + 1)}.
                      </span>
                      {std.taskTitle}
                    </p>
                    <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-semibold ${
                          std.isMandatory ? 'text-[#dc2626]' : 'text-[#1e3a8a]'
                        }`}
                      >
                        {std.isMandatory ? 'अनिवार्य नमूना कार्य' : 'नमूना कार्य'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{std.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{std.department}</span>
                      {std.defaultMinutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>सुझाव समय: {formatDurationNepali(std.defaultMinutes)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {alreadyCopied ? (
                      <span className="text-xs font-medium text-emerald-700">व्यक्तिगत सूचीमा छ</span>
                    ) : (
                      <button
                        type="button"
                        disabled={copyingId === std.id}
                        onClick={() => handleCopyStandardTask(std)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                        व्यक्तिगत सूचीमा थप्नुहोस्
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Add New Template Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white border border-slate-200 rounded-xl p-5"
      >
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          व्यक्तिगत नियमित कार्य थप्नुहोस्
        </h3>
        {error && (
          <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label htmlFor="tpl-title" className="block text-xs font-medium text-slate-600 mb-1">
              कार्यको विवरण *
            </label>
            <input
              id="tpl-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.TASK_TITLE_MAX_LEN}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="जस्तै: उजुरी छानबिन मिसिल अध्ययन तथा टिप्पणी लेखन"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="tpl-cat" className="block text-xs font-medium text-slate-600 mb-1">
              कार्य वर्ग *
            </label>
            <select
              id="tpl-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              {TASK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              थप्नुहोस्
            </button>
          </div>
        </div>
      </form>

      {/* Templates Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            तपाईंको व्यक्तिगत सूचीकृत कार्यहरू ({toNepaliDigits(templates.length)})
          </h3>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : templates.length === 0 ? (
          <div className="p-10 text-center">
            <ListPlus className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              हालसम्म कुनै व्यक्तिगत कार्य सूचीकृत गरिएको छैन
            </p>
            <p className="mt-1 text-xs text-slate-500">
              माथिको फारमबाट नियमित कार्य थप्नुहोस् वा नमूना सूची प्रयोग गर्नुहोस्।
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {templates.map((tpl, idx) => {
              const isEditing = editingId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  {isEditing ? (
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.TASK_TITLE_MAX_LEN}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="sm:col-span-7 px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="sm:col-span-5 px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                      >
                        {TASK_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">
                        <span className="tabular-nums text-slate-400 mr-2">
                          {toNepaliDigits(idx + 1)}.
                        </span>
                        {tpl.taskTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{tpl.category}</p>
                    </div>
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(tpl.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1e3a8a] rounded-md hover:bg-blue-900"
                        >
                          <Check className="w-3.5 h-3.5" />
                          सुरक्षित
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200"
                        >
                          <X className="w-3.5 h-3.5" />
                          रद्द
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(tpl)}
                          aria-label="सम्पादन गर्नुहोस्"
                          className="p-2 text-slate-500 hover:text-[#1e3a8a] hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tpl.id)}
                          aria-label="हटाउनुहोस्"
                          className="p-2 text-slate-500 hover:text-[#dc2626] hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
