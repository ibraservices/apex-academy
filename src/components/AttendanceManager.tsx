import { useState, useEffect, useMemo } from 'react';
import { 
  UserCheck, 
  Calendar, 
  Search, 
  Save, 
  Printer, 
  MessageCircle, 
  History, 
  Layers, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Trash2, 
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import { 
  type Group, 
  type Teacher, 
  type Lesson, 
  type Enrollment, 
  type Student, 
  type AcademicLevel,
  type AttendanceRecord,
  getAttendance,
  saveAttendanceBatch,
  deleteAttendanceSession
} from '../lib/db';

interface AttendanceManagerProps {
  groups: Group[];
  teachers: Teacher[];
  lessons: Lesson[];
  enrollments: Enrollment[];
  students: Student[];
  academicLevels: AcademicLevel[];
  associationName?: string;
  associationId?: string;
}

export const AttendanceManager = ({
  groups,
  teachers,
  lessons,
  enrollments,
  students,
  academicLevels,
  associationName = 'مركز أيبكس للدعم واللغات',
  associationId
}: AttendanceManagerProps) => {
  // الحالات العامة
  const [selectedGroupId, setSelectedGroupId] = useState<string>(groups[0]?.id || '');
  const [sessionDate, setSessionDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [activeTab, setActiveTab] = useState<'record' | 'history'>('record');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'absent' | 'late'>('all');
  
  // بيانات الحضور للحصة المحددة
  const [attendanceData, setAttendanceData] = useState<Record<string, { status: 'present' | 'absent' | 'late'; notes: string }>>({});
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // أرشيف الحصص السابقة
  const [historyRecords, setHistoryRecords] = useState<AttendanceRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // نافذة الطباعة
  const [printDate, setPrintDate] = useState<string | null>(null);

  // الفوج المختار حالياً
  const currentGroup = useMemo(() => {
    return groups.find(g => g.id === selectedGroupId) || null;
  }, [groups, selectedGroupId]);

  const currentTeacher = useMemo(() => {
    return teachers.find(t => t.id === currentGroup?.teacher_id) || null;
  }, [teachers, currentGroup]);

  const currentLesson = useMemo(() => {
    return lessons.find(l => l.id === currentGroup?.lesson_id) || null;
  }, [lessons, currentGroup]);

  const currentLevel = useMemo(() => {
    return academicLevels.find(l => l.id === currentGroup?.level_id) || null;
  }, [academicLevels, currentGroup]);

  // التلاميذ المسجلون في هذا الفوج
  const groupStudents = useMemo(() => {
    if (!selectedGroupId) return [];
    const groupEnrollments = enrollments.filter(e => e.group_id === selectedGroupId);
    return students
      .filter(s => groupEnrollments.some(e => e.student_id === s.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [enrollments, selectedGroupId, students]);

  // جلب سجل الحضور للحصة المحددة عند تغيير الفوج أو التاريخ
  useEffect(() => {
    if (!selectedGroupId || !sessionDate) return;

    let isMounted = true;
    const fetchSessionAttendance = async () => {
      setLoadingAttendance(true);
      try {
        const records = await getAttendance(selectedGroupId, sessionDate);
        if (!isMounted) return;

        const map: Record<string, { status: 'present' | 'absent' | 'late'; notes: string }> = {};
        
        // تعبئة السجلات المحفوظة
        records.forEach(r => {
          map[r.student_id] = {
            status: r.status,
            notes: r.notes || ''
          };
        });

        // لأي تلميذ في الفوج لم يسجل بعد، نضعه افتراضياً كـ 'present' (حاضر)
        groupStudents.forEach(st => {
          if (!map[st.id]) {
            map[st.id] = {
              status: 'present',
              notes: ''
            };
          }
        });

        setAttendanceData(map);
      } catch (err) {
        console.error('Error fetching attendance:', err);
      } finally {
        if (isMounted) setLoadingAttendance(false);
      }
    };

    fetchSessionAttendance();
    return () => {
      isMounted = false;
    };
  }, [selectedGroupId, sessionDate, groupStudents]);

  // جلب أرشيف الحصص السابقة لهذا الفوج
  const loadHistory = async () => {
    if (!selectedGroupId) return;
    setLoadingHistory(true);
    try {
      const records = await getAttendance(selectedGroupId);
      setHistoryRecords(records);
    } catch (err) {
      console.error('Error fetching history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab, selectedGroupId]);

  // تغيير حالة تلميذ
  const handleStatusChange = (studentId: string, status: 'present' | 'absent' | 'late') => {
    setAttendanceData(prev => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        status
      }
    }));
  };

  // تغيير ملاحظة تلميذ
  const handleNotesChange = (studentId: string, notes: string) => {
    setAttendanceData(prev => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        notes
      }
    }));
  };

  // تحديد الكل كـ حاضر
  const handleMarkAll = (status: 'present' | 'absent') => {
    const updated: Record<string, { status: 'present' | 'absent' | 'late'; notes: string }> = {};
    groupStudents.forEach(st => {
      updated[st.id] = {
        status,
        notes: attendanceData[st.id]?.notes || ''
      };
    });
    setAttendanceData(updated);
  };

  // حفظ سجل الحضور
  const handleSaveAttendance = async () => {
    if (!selectedGroupId || !sessionDate) return;

    setIsSaving(true);
    setSaveSuccessMsg(null);
    try {
      const resolvedAssocId = associationId || currentGroup?.association_id || undefined;
      const recordsToSave = groupStudents.map(student => ({
        student_id: student.id,
        group_id: selectedGroupId,
        session_date: sessionDate,
        status: attendanceData[student.id]?.status || 'present',
        notes: attendanceData[student.id]?.notes || '',
        association_id: resolvedAssocId
      }));

      await saveAttendanceBatch(recordsToSave);
      setSaveSuccessMsg('تم حفظ وتحديث سجل الحضور بنجاح في السحابة!');
      // تحديث الأرشيف فوراً حتى تظهر الحصة عند الانتقال إلى تبويب السجل
      if (activeTab === 'history') {
        await loadHistory();
      }
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch (err: any) {
      alert('حدث خطأ أثناء حفظ سجل الحضور: ' + (err.message || ''));
    } finally {
      setIsSaving(false);
    }
  };

  // حذف جلسة حضور من الأرشيف
  const handleDeleteSession = async (dateToDelete: string) => {
    if (!window.confirm(`هل أنت متأكد من حذف سجل حضور حصة تاريخ (${dateToDelete})؟`)) {
      return;
    }
    try {
      await deleteAttendanceSession(selectedGroupId, dateToDelete);
      await loadHistory();
      if (sessionDate === dateToDelete) {
        // إعادة تهيئة
        const resetMap: Record<string, { status: 'present' | 'absent' | 'late'; notes: string }> = {};
        groupStudents.forEach(st => {
          resetMap[st.id] = { status: 'present', notes: '' };
        });
        setAttendanceData(resetMap);
      }
    } catch (err: any) {
      alert('تعذر حذف السجل: ' + err.message);
    }
  };

  // إرسال رسالة واتساب لولي أمر التلميذ الغائب / المتأخر
  const handleSendWhatsApp = (student: Student) => {
    const studentStatus = attendanceData[student.id]?.status || 'absent';
    const statusText = studentStatus === 'absent' ? 'تغيب(ت)' : 'تأخر(ت)';
    const lessonName = currentLesson?.name || 'الحصة الدراسية';
    const groupName = currentGroup?.name || '';

    // صياغة الرسالة المهذبة
    const message = `السلام عليكم ورحمة الله وبركاته 🌸\n` +
      `تحية طيبة من إدارة *${associationName}*.\n\n` +
      `نحيطكم علماً بأن التلميذ(ة): *${student.name}*\n` +
      `قد ${statusText} اليوم (${sessionDate}) عن حصة مادة: *${lessonName}* (فوج ${groupName}).\n\n` +
      `نرجو الاطمئنان عليه(ا) وموافاتنا ببيان سبب الغياب.\n` +
      `مع خالص الشكر والتقدير.\n` +
      `إدارة المركز`;

    // تنظيف رقم الهاتف (حذف المسافات وتحويل الصفر المبدئي إلى صيغة دولية مغربية +212 إن وجد)
    let phone = (student.parent_phone || '').replace(/[\s\-\(\)]/g, '');
    if (phone.startsWith('0')) {
      phone = '212' + phone.substring(1);
    } else if (phone.startsWith('+')) {
      phone = phone.substring(1);
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  // إحصائيات سريعة للحصة الحالية
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;

    groupStudents.forEach(st => {
      const stStatus = attendanceData[st.id]?.status || 'present';
      if (stStatus === 'present') present++;
      else if (stStatus === 'absent') absent++;
      else if (stStatus === 'late') late++;
    });

    const total = groupStudents.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    return { total, present, absent, late, rate };
  }, [groupStudents, attendanceData]);

  // تصفية التلاميذ حسب البحث والحالة
  const filteredStudents = useMemo(() => {
    return groupStudents.filter(st => {
      const matchesSearch = (st.name || '').toLowerCase().includes((searchTerm || '').toLowerCase()) ||
                            (st.parent_phone || '').includes(searchTerm || '');
      const stStatus = attendanceData[st.id]?.status || 'present';
      const matchesStatus = statusFilter === 'all' || stStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [groupStudents, searchTerm, statusFilter, attendanceData]);

  // تجميع الحصص في الأرشيف حسب التاريخ
  const archivedSessions = useMemo(() => {
    const datesMap: Record<string, { date: string; present: number; absent: number; late: number; total: number }> = {};
    historyRecords.forEach(r => {
      if (!datesMap[r.session_date]) {
        datesMap[r.session_date] = { date: r.session_date, present: 0, absent: 0, late: 0, total: 0 };
      }
      datesMap[r.session_date].total++;
      if (r.status === 'present') datesMap[r.session_date].present++;
      else if (r.status === 'absent') datesMap[r.session_date].absent++;
      else if (r.status === 'late') datesMap[r.session_date].late++;
    });

    return Object.values(datesMap).sort((a, b) => b.date.localeCompare(a.date));
  }, [historyRecords]);

  return (
    <div>
      {/* عنوان الصفحة الرئيسي */}
      <div className="page-header">
        <div className="page-title">
          <h2>تسجيل الحضور والغياب</h2>
          <p>تسجيل ومتابعة حضور وغياب التلاميذ في الحصص اليومية، وإشعار أولياء الأمور عبر واتساب</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            className="btn btn-outline" 
            onClick={() => setPrintDate(sessionDate)}
            disabled={groupStudents.length === 0}
          >
            <Printer size={18} style={{ marginLeft: '6px' }} />
            طباعة تقرير الحصة
          </button>
          <button 
            className="btn btn-primary" 
            onClick={handleSaveAttendance}
            disabled={isSaving || groupStudents.length === 0}
          >
            <Save size={18} style={{ marginLeft: '6px' }} />
            {isSaving ? 'جاري الحفظ...' : 'حفظ سجل الحضور'}
          </button>
        </div>
      </div>

      {/* رسالة النجاح عند الحفظ */}
      {saveSuccessMsg && (
        <div style={{
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          color: '#065f46',
          padding: '12px 16px',
          borderRadius: '10px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontWeight: 700,
          animation: 'fadeIn 0.3s ease'
        }}>
          <CheckCircle2 size={20} style={{ color: '#059669' }} />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* شريط اختيار الفوج وتاريخ الحصة */}
      <div className="filters-container" style={{ alignItems: 'flex-end', backgroundColor: '#ffffff', padding: '20px', borderRadius: '14px', border: '1px solid var(--border-color)', marginBottom: '24px' }}>
        <div className="filter-group" style={{ flex: '1 1 280px' }}>
          <label className="filter-label" style={{ fontWeight: 800 }}>
            <Layers size={16} style={{ display: 'inline', marginLeft: '6px', color: 'var(--primary-green)' }} />
            اختر الفوج الدراسي *
          </label>
          <select 
            className="filter-input" 
            value={selectedGroupId} 
            onChange={(e) => setSelectedGroupId(e.target.value)}
            style={{ fontWeight: 700 }}
          >
            {groups.length === 0 && <option value="">لا توجد أفواج مسجلة</option>}
            {groups.map(g => {
              const lsn = lessons.find(l => l.id === g.lesson_id);
              const tch = teachers.find(t => t.id === g.teacher_id);
              return (
                <option key={g.id} value={g.id}>
                  {g.name} - {lsn?.name || ''} ({tch?.name || ''})
                </option>
              );
            })}
          </select>
        </div>

        <div className="filter-group" style={{ flex: '0 1 200px' }}>
          <label className="filter-label" style={{ fontWeight: 800 }}>
            <Calendar size={16} style={{ display: 'inline', marginLeft: '6px', color: 'var(--primary-green)' }} />
            تاريخ الحصة *
          </label>
          <input 
            type="date" 
            className="filter-input"
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            style={{ fontWeight: 700 }}
          />
        </div>

        {/* أزرار التبديل بين تسجيل الحصة وسجل الحصص السابقة */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '2px' }}>
          <button 
            type="button" 
            className={`btn ${activeTab === 'record' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('record')}
            style={{ padding: '9px 16px' }}
          >
            <UserCheck size={16} style={{ marginLeft: '6px' }} />
            تسجيل الحصة
          </button>
          <button 
            type="button" 
            className={`btn ${activeTab === 'history' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('history')}
            style={{ padding: '9px 16px' }}
          >
            <History size={16} style={{ marginLeft: '6px' }} />
            سجل الحصص السابقة
          </button>
        </div>
      </div>

      {/* تفاصيل الفوج المختار والشريط الإحصائي */}
      {currentGroup && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          marginBottom: '24px'
        }}>
          <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: 'var(--primary-green-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary-green)' }}>
              <Layers size={22} />
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>الفوج والمادة</div>
              <div style={{ fontWeight: 800, color: 'var(--text-dark)', fontSize: '0.95rem' }}>{currentGroup.name}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--primary-green)', fontWeight: 600 }}>{currentLesson?.name} - {currentTeacher?.name}</div>
            </div>
          </div>

          <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569' }}>
              <UserCheck size={22} />
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>تلاميذ الفوج</div>
              <div style={{ fontWeight: 800, color: 'var(--text-dark)', fontSize: '1.2rem' }}>{stats.total} <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>تلميذ/ة</span></div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>نسبة الحضور: <strong>{stats.rate}%</strong></div>
            </div>
          </div>

          <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
              <CheckCircle2 size={22} />
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: '#166534' }}>الحاضرون</div>
              <div style={{ fontWeight: 800, color: '#15803d', fontSize: '1.3rem' }}>{stats.present}</div>
              <div style={{ fontSize: '0.75rem', color: '#16a34a' }}>{stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : 0}% من الفوج</div>
            </div>
          </div>

          <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
              <XCircle size={22} />
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: '#991b1b' }}>الغائبون</div>
              <div style={{ fontWeight: 800, color: '#b91c1c', fontSize: '1.3rem' }}>{stats.absent}</div>
              <div style={{ fontSize: '0.75rem', color: '#dc2626' }}>{stats.total > 0 ? Math.round((stats.absent / stats.total) * 100) : 0}% من الفوج</div>
            </div>
          </div>

          <div style={{ backgroundColor: '#ffffff', padding: '16px', borderRadius: '12px', border: '1px solid #fed7aa', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#ffedd5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ea580c' }}>
              <Clock size={22} />
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: '#9a3412' }}>المتأخرون</div>
              <div style={{ fontWeight: 800, color: '#c2410c', fontSize: '1.3rem' }}>{stats.late}</div>
              <div style={{ fontSize: '0.75rem', color: '#ea580c' }}>يحتاج متابعة</div>
            </div>
          </div>
        </div>
      )}

      {/* تبويب 1: تسجيل الحصة */}
      {activeTab === 'record' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid var(--border-color)', padding: '20px' }}>
          {/* شريط الإجراءات السريعة والبحث */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button 
                type="button" 
                className="btn btn-outline" 
                onClick={() => handleMarkAll('present')}
                style={{ fontSize: '0.85rem', color: '#16a34a', borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' }}
              >
                <CheckCircle2 size={16} style={{ marginLeft: '4px' }} />
                تحديد الكل كـ حاضر ✅
              </button>
              <button 
                type="button" 
                className="btn btn-outline" 
                onClick={() => handleMarkAll('absent')}
                style={{ fontSize: '0.85rem', color: '#dc2626', borderColor: '#fecaca', backgroundColor: '#fef2f2' }}
              >
                <XCircle size={16} style={{ marginLeft: '4px' }} />
                تحديد الكل كـ غائب ❌
              </button>
            </div>

            {/* الفلاتر والبحث */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', width: '220px' }}>
                <input 
                  type="text" 
                  className="filter-input"
                  placeholder="ابحث باسم التلميذ..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: '100%', paddingRight: '36px', fontSize: '0.85rem' }}
                />
                <Search size={16} style={{ position: 'absolute', right: '12px', top: '10px', color: 'var(--text-light)' }} />
              </div>

              <select 
                className="filter-input" 
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                style={{ fontSize: '0.85rem', width: '130px' }}
              >
                <option value="all">كل الحالات</option>
                <option value="present">الحاضرون فقط</option>
                <option value="absent">الغائبون فقط</option>
                <option value="late">المتأخرون فقط</option>
              </select>
            </div>
          </div>

          {/* جدول تسجيل الحضور */}
          {loadingAttendance ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              جاري تحميل سجل حضور الحصة...
            </div>
          ) : filteredStudents.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-main)', borderBottom: '2px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    <th style={{ padding: '12px 16px', width: '50px', textAlign: 'center' }}>#</th>
                    <th style={{ padding: '12px 16px', minWidth: '180px' }}>اسم التلميذ(ة)</th>
                    <th style={{ padding: '12px 16px', minWidth: '150px' }}>ولي الأمر والهاتف</th>
                    <th style={{ padding: '12px 16px', minWidth: '280px', textAlign: 'center' }}>تسجيل حالة الحضور</th>
                    <th style={{ padding: '12px 16px', minWidth: '220px' }}>ملاحظات الحصة</th>
                    <th style={{ padding: '12px 16px', width: '120px', textAlign: 'center' }}>إشعار واتساب</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student, index) => {
                    const currentStatus = attendanceData[student.id]?.status || 'present';
                    const currentNotes = attendanceData[student.id]?.notes || '';

                    return (
                      <tr 
                        key={student.id} 
                        style={{ 
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: currentStatus === 'absent' ? '#fff5f5' : (currentStatus === 'late' ? '#fffbeb' : '#ffffff'),
                          transition: 'background-color 0.2s'
                        }}
                      >
                        <td style={{ padding: '12px 16px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: 700 }}>
                          {index + 1}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 800, color: 'var(--text-dark)' }}>{student.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {currentLevel?.name || ''} - {currentGroup?.specialization || 'علمي'}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{student.parent_name || 'غير مسجل'}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', direction: 'ltr', textAlign: 'right' }}>
                            {student.parent_phone || 'بدون هاتف'}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                          {/* أزرار اختيار الحالة الثلاثية */}
                          <div style={{ display: 'inline-flex', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '10px', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(student.id, 'present')}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 14px',
                                borderRadius: '8px',
                                border: 'none',
                                cursor: 'pointer',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                                transition: 'all 0.2s',
                                backgroundColor: currentStatus === 'present' ? '#16a34a' : 'transparent',
                                color: currentStatus === 'present' ? '#ffffff' : '#64748b'
                              }}
                            >
                              <CheckCircle2 size={16} />
                              <span>حاضر</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStatusChange(student.id, 'late')}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 14px',
                                borderRadius: '8px',
                                border: 'none',
                                cursor: 'pointer',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                                transition: 'all 0.2s',
                                backgroundColor: currentStatus === 'late' ? '#ea580c' : 'transparent',
                                color: currentStatus === 'late' ? '#ffffff' : '#64748b'
                              }}
                            >
                              <Clock size={16} />
                              <span>متأخر</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStatusChange(student.id, 'absent')}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 14px',
                                borderRadius: '8px',
                                border: 'none',
                                cursor: 'pointer',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                                transition: 'all 0.2s',
                                backgroundColor: currentStatus === 'absent' ? '#dc2626' : 'transparent',
                                color: currentStatus === 'absent' ? '#ffffff' : '#64748b'
                              }}
                            >
                              <XCircle size={16} />
                              <span>غائب</span>
                            </button>
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <input 
                            type="text" 
                            className="form-input"
                            placeholder={currentStatus === 'late' ? 'مثال: تأخر 15 دقيقة...' : (currentStatus === 'absent' ? 'مبرر الغياب إن وجد...' : 'ملاحظة اختيارية...')}
                            value={currentNotes}
                            onChange={(e) => handleNotesChange(student.id, e.target.value)}
                            style={{ padding: '6px 10px', fontSize: '0.85rem', width: '100%' }}
                          />
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                          {currentStatus !== 'present' && student.parent_phone ? (
                            <button
                              type="button"
                              onClick={() => handleSendWhatsApp(student)}
                              title="إرسال إشعار غياب لولي الأمر عبر واتساب"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                backgroundColor: '#25D366',
                                color: '#ffffff',
                                border: 'none',
                                padding: '6px 12px',
                                borderRadius: '8px',
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                boxShadow: '0 2px 4px rgba(37, 211, 102, 0.25)',
                                transition: 'transform 0.15s ease'
                              }}
                            >
                              <MessageCircle size={16} />
                              <span>واتساب</span>
                            </button>
                          ) : (
                            <span style={{ color: 'var(--text-light)', fontSize: '0.8rem' }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-muted)' }}>
              <AlertCircle size={40} style={{ color: 'var(--text-light)', marginBottom: '10px' }} />
              <h4>لا يوجد تلاميذ مسجلون في هذا الفوج حالياً</h4>
              <p style={{ fontSize: '0.85rem' }}>يمكنك تسجيل تلاميذ في هذا الفوج عبر شاشة إدارة التلاميذ لتتمكن من رصد حضورهم.</p>
            </div>
          )}

          {/* زر حفظ سفلي عائم للتسهيل */}
          {filteredStudents.length > 0 && (
            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
              <button 
                className="btn btn-outline" 
                onClick={() => setPrintDate(sessionDate)}
              >
                <Printer size={18} style={{ marginLeft: '6px' }} />
                معاينة وطباعة التقرير
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleSaveAttendance}
                disabled={isSaving}
                style={{ minWidth: '180px' }}
              >
                <Save size={18} style={{ marginLeft: '6px' }} />
                {isSaving ? 'جاري الحفظ...' : 'حفظ سجل الحضور'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* تبويب 2: سجل الحصص السابقة والأرشيف */}
      {activeTab === 'history' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid var(--border-color)', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-dark)' }}>
              أرشيف الحصص المسجلة لفوج: {currentGroup?.name}
            </h3>
            <button className="btn btn-outline" onClick={loadHistory} style={{ fontSize: '0.85rem' }}>
              <RotateCcw size={16} style={{ marginLeft: '6px' }} />
              تحديث الأرشيف
            </button>
          </div>

          {loadingHistory ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              جاري تحميل سجل الحصص السابقة...
            </div>
          ) : archivedSessions.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-main)', borderBottom: '2px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    <th style={{ padding: '12px 16px' }}>تاريخ الحصة</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>إجمالي المسجلين</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center', color: '#16a34a' }}>حاضرون</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center', color: '#dc2626' }}>غائبون</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center', color: '#ea580c' }}>متأخرون</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>نسبة الحضور</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {archivedSessions.map((session) => {
                    const rate = session.total > 0 ? Math.round(((session.present + session.late) / session.total) * 100) : 0;

                    return (
                      <tr key={session.date} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 16px', fontWeight: 800, color: 'var(--text-dark)' }}>
                          <Calendar size={16} style={{ display: 'inline', marginLeft: '6px', color: 'var(--primary-green)' }} />
                          {session.date}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 700 }}>
                          {session.total} تلميذ
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 800, color: '#16a34a' }}>
                          {session.present}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 800, color: '#dc2626' }}>
                          {session.absent}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 800, color: '#ea580c' }}>
                          {session.late}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                            <div style={{ width: '80px', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ width: `${rate}%`, height: '100%', backgroundColor: rate > 75 ? '#16a34a' : (rate > 50 ? '#ea580c' : '#dc2626') }}></div>
                            </div>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{rate}%</span>
                          </div>
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-outline"
                              onClick={() => {
                                setSessionDate(session.date);
                                setActiveTab('record');
                              }}
                              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                            >
                              عرض / تعديل
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline"
                              onClick={() => setPrintDate(session.date)}
                              style={{ padding: '6px 10px', fontSize: '0.8rem', color: 'var(--primary-green)' }}
                              title="طباعة تقرير الحصة"
                            >
                              <Printer size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon-only danger"
                              onClick={() => handleDeleteSession(session.date)}
                              title="حذف هذا السجل"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
              لم يتم تسجيل أي حصص سابقة لهذا الفوج بعد.
            </div>
          )}
        </div>
      )}

      {/* نافذة معاينة وطباعة تقرير حضور الحصة */}
      {printDate && (
        <div className="modal-overlay printable-attendance-wrapper">
          <div className="modal-content" style={{ maxWidth: '850px', width: '95%' }}>
            <div className="modal-header no-print">
              <h3 className="modal-title">معاينة تقرير الحضور والغياب للطباعة</h3>
              <button className="modal-close-btn" onClick={() => setPrintDate(null)}>✕</button>
            </div>

            <div className="modal-body">
              <div className="printable-attendance" style={{ padding: '10px' }}>
                {currentGroup?.schedule && (
                  <div className="attendance-print-schedule" style={{
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    color: 'var(--text-dark)',
                    padding: '6px 12px',
                    marginBottom: '8px',
                    borderBottom: '2px solid var(--primary-green)'
                  }}>
                    <strong>توقيت الحصص:</strong> {currentGroup.schedule}
                  </div>
                )}

                {/* بيانات الفوج والأستاذ وتاريخ الحصة */}
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', backgroundColor: '#f8fafc', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '16px', fontSize: '0.85rem' }}>
                  <div><strong>تاريخ الحصة:</strong> {printDate}</div>
                  <div><strong>الفوج:</strong> {currentGroup?.name}</div>
                  <div><strong>المادة:</strong> {currentLesson?.name}</div>
                  <div><strong>الأستاذ:</strong> {currentTeacher?.name}</div>
                  <div><strong>المستوى:</strong> {currentLevel?.name || 'علمي'}</div>
                </div>

                {/* جدول تقرير الحضور للطباعة */}
                <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '24px', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1' }}>
                      <th style={{ border: '1px solid #cbd5e1', padding: '8px', width: '40px', textAlign: 'center' }}>#</th>
                      <th style={{ border: '1px solid #cbd5e1', padding: '8px', textAlign: 'right' }}>اسم التلميذ(ة)</th>
                      <th style={{ border: '1px solid #cbd5e1', padding: '8px', width: '120px', textAlign: 'center' }}>هاتف ولي الأمر</th>
                      <th style={{ border: '1px solid #cbd5e1', padding: '8px', width: '100px', textAlign: 'center' }}>الحالة</th>
                      <th style={{ border: '1px solid #cbd5e1', padding: '8px', textAlign: 'right' }}>الملاحظات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupStudents.map((st, i) => {
                      const stStatus = attendanceData[st.id]?.status || 'present';
                      const stNotes = attendanceData[st.id]?.notes || '';
                      const statusLabel = stStatus === 'present' ? 'حاضر ✅' : (stStatus === 'absent' ? 'غائب ❌' : 'متأخر ⏱️');

                      return (
                        <tr key={st.id} style={{ border: '1px solid #cbd5e1' }}>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px', textAlign: 'center' }}>{i + 1}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px', fontWeight: 'bold' }}>{st.name}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px', textAlign: 'center', direction: 'ltr' }}>{st.parent_phone || '—'}</td>
                          <td style={{ 
                            border: '1px solid #cbd5e1', 
                            padding: '8px', 
                            textAlign: 'center',
                            fontWeight: 'bold',
                            color: stStatus === 'present' ? '#15803d' : (stStatus === 'absent' ? '#b91c1c' : '#c2410c')
                          }}>
                            {statusLabel}
                          </td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '8px' }}>{stNotes || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* ملخص إحصائي وتوقيعات */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderTop: '1px solid #cbd5e1', paddingTop: '16px' }}>
                  <div style={{ fontSize: '0.85rem' }}>
                    <div><strong>إجمالي التلاميذ:</strong> {stats.total} | <strong>حاضرون:</strong> {stats.present} | <strong>غائبون:</strong> {stats.absent} | <strong>متأخرون:</strong> {stats.late}</div>
                    <div style={{ marginTop: '4px' }}><strong>نسبة الحضور:</strong> {stats.rate}%</div>
                  </div>
                  <div style={{ display: 'flex', gap: '40px', fontSize: '0.85rem', textAlign: 'center' }}>
                    <div>
                      <div>توقيع الأستاذ(ة):</div>
                      <div style={{ marginTop: '30px' }}>...........................</div>
                    </div>
                    <div>
                      <div>خاتم وإدارة المركز:</div>
                      <div style={{ marginTop: '30px' }}>...........................</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer no-print">
              <button type="button" className="btn btn-outline" onClick={() => setPrintDate(null)}>
                إغلاق
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={18} style={{ marginLeft: '6px' }} />
                طباعة التقرير
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
