import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ClipboardList,
  Edit2,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createStandardBranchTask,
  deleteStandardBranchTask,
  updateStandardBranchTask,
} from '../services/firestoreService';
import {
  ALL_BRANCHES_SCOPE,
  NVC_DEPARTMENTS,
  SCHEMA_LIMITS,
  StandardBranchTask,
  TASK_CATEGORIES,
} from '../types';
import { formatDurationNepali, toNepaliDigits } from '../utils/nepaliCalendar';

interface StandardTasksManagerProps {
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'supervisor';
  fixedDepartment?: string;
  standardTasks: StandardBranchTask[];
  loading: boolean;
}

export const StandardTasksManager: React.FC<StandardTasksManagerProps> = ({
  actorUid,
  actorName,
  actorRole,
  fixedDepartment,
  standardTasks,
  loading,
}) => {
  const initialDepartment =
    actorRole === 'supervisor' && fixedDepartment ? fixedDepartment : ALL_BRANCHES_SCOPE;

  const [department, setDepartment] = useState<string>(initialDepartment);
  const [taskTitle, setTaskTitle] = useState('');
  const [category, setCategory] = useState<string>(TASK_CATEGORIES[0]);
  const [defaultMinutes, setDefaultMinutes] = useState<number>(60);
  const [isMandatory, setIsMandatory] = useState<boolean>(true);
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDepartment, setEditDepartment] = useState<string>(initialDepartment);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(TASK_CATEGORIES[0]);
  const [editMinutes, setEditMinutes] = useState<number>(60);
  const [editMandatory, setEditMandatory] = useState<boolean>(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleTasks = useMemo(() => {
    const filtered = standardTasks.filter((task) => {
      if (actorRole === 'supervisor' && fixedDepartment) {
        if (task.department !== fixedDepartment && task.department !== ALL_BRANCHES_SCOPE) {
          return false;
        }
      }
      if (branchFilter !== 'all' && task.department !== branchFilter) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isMandatory !== b.isMandatory) return a.isMandatory ? -1 : 1;
      if (a.department !== b.department) return a.department.localeCompare(b.department);
      return a.taskTitle.localeCompare(b.taskTitle);
    });
  }, [standardTasks, actorRole, fixedDepartment, branchFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!taskTitle.trim()) {
      setError('कृपया नमूना कार्यको शीर्षक लेख्नुहोस्।');
      return;
    }

    const targetDept =
      actorRole === 'supervisor' && fixedDepartment ? fixedDepartment : department;

    setSaving(true);
    try {
      await createStandardBranchTask({
        department: targetDept,
        taskTitle,
        category,
        isMandatory,
        defaultMinutes,
        createdBy: actorUid,
        createdByName: actorName,
        createdByRole: actorRole,
      });
      setTaskTitle('');
      setFeedback('नयाँ नमूना कार्य सफलतापूर्वक सूचीकृत गरियो।');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'नमूना कार्य थप्न समस्या देखियो।'
      );
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (task: StandardBranchTask) => {
    setEditingId(task.id);
    setEditDepartment(task.department);
    setEditTitle(task.taskTitle);
    setEditCategory(task.category);
    setEditMinutes(task.defaultMinutes);
    setEditMandatory(task.isMandatory);
    setError(null);
    setFeedback(null);
  };

  const handleSaveEdit = async (task: StandardBranchTask) => {
    setError(null);
    setFeedback(null);
    if (!editTitle.trim()) {
      setError('नमूना कार्यको शीर्षक खाली हुनुहुँदैन।');
      return;
    }
    setSaving(true);
    try {
      await updateStandardBranchTask(
        task,
        {
          department: actorRole === 'admin' ? editDepartment : undefined,
          taskTitle: editTitle,
          category: editCategory,
          isMandatory: editMandatory,
          defaultMinutes: editMinutes,
        },
        actorRole
      );
      setEditingId(null);
      setFeedback('नमूना कार्य अद्यावधिक गरियो।');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'नमूना कार्य अद्यावधिक गर्न सकिएन।'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (task: StandardBranchTask) => {
    setError(null);
    setFeedback(null);
    setDeletingId(task.id);
    try {
      await deleteStandardBranchTask(task.id);
      if (editingId === task.id) setEditingId(null);
      setFeedback(`"${task.taskTitle}" नमूना कार्य सूचीबाट हटाइयो।`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'नमूना कार्य हटाउन सकिएन।'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          {actorRole === 'admin'
            ? 'केन्द्रीय तथा शाखा नमूना कार्य टेम्प्लेट व्यवस्थापन'
            : 'शाखा स्तरीय नमूना कार्य सूची व्यवस्थापन'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {actorRole === 'admin'
            ? 'प्रशासकले सम्पूर्ण केन्द्र वा निश्चित शाखाका लागि अनिवार्य/नमूना कार्य टेम्प्लेट तोक्न सक्नुहुन्छ। कर्मचारीको दैनिक अभिलेख फारममा यी कार्यहरू स्वतः उपलब्ध हुनेछन्।'
            : `तपाईंको शाखा (${fixedDepartment || ''}) का कर्मचारीहरूले दैनिक कार्य अभिलेखमा प्रयोग गर्ने नमूना कार्यहरू यहाँबाट थप्नुहोस् वा परिमार्जन गर्नुहोस्।`}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-[#dc2626]"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Create Standard Branch Task Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#1e3a8a]" />
          <h3 className="text-sm font-semibold text-slate-900">नयाँ नमूना कार्य थप्नुहोस्</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="std-task-dept"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              लक्षित शाखा
            </label>
            {actorRole === 'admin' ? (
              <select
                id="std-task-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
              >
                <option value={ALL_BRANCHES_SCOPE}>
                  {ALL_BRANCHES_SCOPE} (केन्द्रीय साझा नमूना)
                </option>
                {NVC_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            ) : (
              <div className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-800 font-medium truncate">
                {fixedDepartment}
              </div>
            )}
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="std-task-title"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              नमूना कार्यको शीर्षक
            </label>
            <input
              id="std-task-title"
              type="text"
              maxLength={SCHEMA_LIMITS.TASK_TITLE_MAX_LEN}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="उदा. दैनिक प्राप्त उजुरी स्क्रिनिङ तथा दर्ता"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="std-task-category"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              कार्य वर्ग
            </label>
            <select
              id="std-task-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              {TASK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label
                htmlFor="std-task-mins"
                className="text-xs font-medium text-slate-700 whitespace-nowrap"
              >
                अनुमानित समय (मिनेट):
              </label>
              <input
                id="std-task-mins"
                type="number"
                min={SCHEMA_LIMITS.DEFAULT_MINUTES_MIN}
                max={SCHEMA_LIMITS.DEFAULT_MINUTES_MAX}
                value={defaultMinutes}
                onChange={(e) => setDefaultMinutes(Number(e.target.value))}
                className="w-24 px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
              />
              {defaultMinutes > 0 && (
                <span className="text-xs text-slate-500 tabular-nums">
                  ({formatDurationNepali(defaultMinutes)})
                </span>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="w-4 h-4 accent-[#dc2626] rounded"
              />
              <span>अनिवार्य नमूना कार्य (Mandatory)</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1e3a8a] hover:bg-[#172e6e] disabled:opacity-60 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'सेभ हुँदैछ...' : 'नमूना कार्य थप्नुहोस्'}
          </button>
        </div>
      </form>

      {/* List of Standard Tasks */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#1e3a8a]" />
            <h3 className="text-sm font-semibold text-slate-900">
              सूचीकृत नमूना कार्यहरू ({toNepaliDigits(visibleTasks.length)})
            </h3>
          </div>

          <select
            aria-label="शाखा अनुसार फिल्टर"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
          >
            <option value="all">सबै देखाइएका शाखा</option>
            <option value={ALL_BRANCHES_SCOPE}>{ALL_BRANCHES_SCOPE} (केन्द्रीय)</option>
            {(actorRole === 'admin'
              ? NVC_DEPARTMENTS
              : fixedDepartment
                ? [fixedDepartment]
                : []
            ).map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            यस शाखाका लागि कुनै नमूना कार्य तोकिएको छैन। माथिको फारमबाट थप्नुहोस्।
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleTasks.map((task) => {
              const isEditing = editingId === task.id;
              const canManage =
                actorRole === 'admin' ||
                (task.createdByRole === 'supervisor' &&
                  task.department === fixedDepartment);

              return (
                <li key={task.id} className="p-4 sm:px-5 hover:bg-slate-50/70 transition-colors">
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                        {actorRole === 'admin' && (
                          <div className="md:col-span-4">
                            <select
                              value={editDepartment}
                              onChange={(e) => setEditDepartment(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              <option value={ALL_BRANCHES_SCOPE}>{ALL_BRANCHES_SCOPE}</option>
                              {NVC_DEPARTMENTS.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className={actorRole === 'admin' ? 'md:col-span-5' : 'md:col-span-8'}>
                          <input
                            type="text"
                            maxLength={SCHEMA_LIMITS.TASK_TITLE_MAX_LEN}
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className={actorRole === 'admin' ? 'md:col-span-3' : 'md:col-span-4'}>
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {TASK_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-600">अनुमानित मिनेट:</span>
                            <input
                              type="number"
                              min={0}
                              max={1440}
                              value={editMinutes}
                              onChange={(e) => setEditMinutes(Number(e.target.value))}
                              className="w-20 px-2 py-1 text-xs border border-slate-300 rounded-lg tabular-nums"
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editMandatory}
                              onChange={(e) => setEditMandatory(e.target.checked)}
                              className="w-4 h-4 accent-[#dc2626]"
                            />
                            <span>अनिवार्य नमूना कार्य</span>
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSaveEdit(task)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            सेभ
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            रद्द
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-slate-900">
                            {task.taskTitle}
                          </p>
                          <span
                            className={`text-xs font-semibold ${
                              task.isMandatory ? 'text-[#dc2626]' : 'text-[#1e3a8a]'
                            }`}
                          >
                            {task.isMandatory ? '[अनिवार्य नमूना कार्य]' : '[नमूना कार्य]'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-slate-500">
                          <span className="font-medium text-slate-700">{task.department}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.category}</span>
                          {task.defaultMinutes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                नमूना समय: {formatDurationNepali(task.defaultMinutes)}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            तोकिएको: {task.createdByRole === 'admin' ? 'प्रशासक (केन्द्र)' : task.createdByName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(task)}
                              aria-label="संशोधन गर्नुहोस्"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#1e3a8a] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              सच्याउनुहोस्
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === task.id}
                              onClick={() => handleDelete(task)}
                              aria-label="हटाउनुहोस्"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#dc2626] hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              हटाउनुहोस्
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <Lock className="w-3.5 h-3.5" />
                            केन्द्रीय नमूना (Read-only)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
