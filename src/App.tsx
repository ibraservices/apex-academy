import { useState, useEffect } from 'react';
import { 
  BookOpen, 
  GraduationCap, 
  Layers, 
  Users,
  UserCheck, 
  LayoutDashboard, 
  Sparkles,
  RefreshCw,
  Wallet,
  LogOut,
  Sliders,
  ShieldAlert
} from 'lucide-react';
import { 
  type Lesson, 
  type Teacher, 
  type Group, 
  type Student, 
  type Enrollment,
  type Expense,
  type Profile,
  type Invoice,
  type InvoiceItem,
  type AcademicLevel,
  getLessons,
  saveLesson,
  deleteLesson,
  getTeachers,
  saveTeacher,
  deleteTeacher,
  getGroups,
  saveGroup,
  deleteGroup,
  getStudents,
  saveStudent,
  deleteStudent,
  getEnrollments,
  saveEnrollment,
  deleteEnrollment,
  getExpenses,
  saveExpense,
  deleteExpense,
  getCurrentProfile,
  isSupabaseConfigured,
  supabase,
  mockLogout,
  getInvoices,
  saveInvoice,
  deleteInvoice,
  getInvoiceItems,
  saveInvoiceItem,
  deleteInvoiceItem,
  getAcademicLevels,
  saveAcademicLevel,
  deleteAcademicLevel,
  initializeDefaultData
} from './lib/db';
import { Dashboard } from './components/Dashboard';
import { LessonsManager } from './components/LessonsManager';
import { TeachersManager } from './components/TeachersManager';
import { GroupsManager } from './components/GroupsManager';
import { StudentsManager } from './components/StudentsManager';
import { ExpensesManager } from './components/ExpensesManager';
import { AuthManager } from './components/AuthManager';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { LandingPage } from './components/LandingPage';
import { LevelsManager } from './components/LevelsManager';
import { AttendanceManager } from './components/AttendanceManager';

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSuspended, setIsSuspended] = useState<boolean>(false);
  const [view, setView] = useState<string>('dashboard');
  const [loading, setLoading] = useState<boolean>(false);
  const [showLogin, setShowLogin] = useState<boolean>(false);

  // الكيانات البرمجية لمدير الجمعية
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [academicLevels, setAcademicLevels] = useState<AcademicLevel[]>([]);

  // تحميل البيانات الخاصة بالجمعية المسجل عليها المستخدم الحالي
  const loadAllData = async () => {
    try {
      setLoading(true);
      const [fetchedLessons, fetchedTeachers, fetchedGroups, fetchedStudents, fetchedEnrollments, fetchedExpenses, fetchedInvoices, fetchedInvoiceItems, fetchedLevels] = await Promise.all([
        getLessons(),
        getTeachers(),
        getGroups(),
        getStudents(),
        getEnrollments(),
        getExpenses(),
        getInvoices(),
        getInvoiceItems(),
        getAcademicLevels()
      ]);

      setLessons(fetchedLessons);
      setTeachers(fetchedTeachers);
      setGroups(fetchedGroups);
      setStudents(fetchedStudents);
      setEnrollments(fetchedEnrollments);
      setExpenses(fetchedExpenses);
      setInvoices(fetchedInvoices);
      setInvoiceItems(fetchedInvoiceItems);
      setAcademicLevels(fetchedLevels);
    } catch (error) {
      console.error('حدث خطأ أثناء تحميل البيانات:', error);
      alert('عذراً، تعذر تحميل البيانات. يرجى مراجعة إعدادات قاعدة البيانات.');
    } finally {
      setLoading(false);
    }
  };

  const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const timeoutErr = new Error('AUTH_TIMEOUT');
        timeoutErr.name = 'AuthTimeoutError';
        reject(timeoutErr);
      }, timeoutMs);

      promise
        .then((value) => {
          clearTimeout(timer);
          resolve(value);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  };

  const isAssociationExpired = (userProfile: Profile | null): boolean => {
    if (!userProfile || !userProfile.association?.trial_ends_at) return false;
    return new Date(userProfile.association.trial_ends_at).getTime() < Date.now();
  };

  const checkAuth = async () => {
    try {
      setAuthLoading(true);
      setAuthError(null);
      const userProfile = await withTimeout(getCurrentProfile(), 10000);
      setIsSuspended(false);
      setProfile(userProfile);
      if (userProfile && userProfile.role === 'association_admin' && !isAssociationExpired(userProfile)) {
        await loadAllData();
      }
    } catch (err: any) {
      console.error('فحص الجلسة فشل:', err);
      // حساب الجمعية المعلّق حالة صلاحية وليست خطأ شبكة — عرض شاشة مخصصة بدون alert()
      if (typeof err?.message === 'string' && err.message.includes('حساب الجمعية معطل')) {
        setProfile(null);
        setAuthError(null);
        setIsSuspended(true);
      } else {
        setAuthError('تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();

    if (isSupabaseConfigured && supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
        if (event === 'SIGNED_IN') {
          await checkAuth();
        } else if (event === 'SIGNED_OUT') {
          setProfile(null);
          setAuthLoading(false);
        }
      });
      return () => subscription.unsubscribe();
    }
  }, []);

  const handleLogout = () => {
    setProfile(null);
    setView('dashboard');
    setShowLogin(false);
  };

  const handleLogoutClick = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      mockLogout();
    }
    handleLogout();
  };

  // دالة مساعدة لتحديث أو إضافة سجل في حالة React محلياً دون إعادة تحميل كامل القاعدة
  const upsertById = <T extends { id: string }>(list: T[], item: T, sortFn?: (a: T, b: T) => number): T[] => {
    const exists = list.some(existing => existing.id === item.id);
    const next = exists
      ? list.map(existing => existing.id === item.id ? item : existing)
      : [...list, item];
    return sortFn ? [...next].sort(sortFn) : next;
  };

  const sortByName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'ar');
  const sortByDateDesc = (field: 'date' | 'invoice_date') => (a: any, b: any) =>
    (b[field] || '').localeCompare(a[field] || '');

  // دالات التحديث مع تمرير معرف الجمعية تلقائياً وتحديث الحالة محلياً فقط
  const handleSaveLesson = async (lessonData: Omit<Lesson, 'id'> & { id?: string }) => {
    const saved = await saveLesson({
      ...lessonData,
      association_id: profile?.association_id || undefined
    });
    setLessons(prev => upsertById(prev, saved, sortByName));
  };

  const handleDeleteLesson = async (id: string) => {
    await deleteLesson(id);
    setLessons(prev => prev.filter(l => l.id !== id));
    setGroups(prev => prev.filter(g => g.lesson_id !== id));
    const removedEnrollmentIds = new Set(enrollments.filter(e => e.lesson_id === id).map(e => e.id));
    setEnrollments(prev => prev.filter(e => e.lesson_id !== id));
    if (removedEnrollmentIds.size > 0) {
      setInvoiceItems(prev => prev.map(ii =>
        ii.enrollment_id && removedEnrollmentIds.has(ii.enrollment_id) ? { ...ii, enrollment_id: null } : ii
      ));
    }
  };

  const handleSaveTeacher = async (teacherData: Omit<Teacher, 'id'> & { id?: string }) => {
    const saved = await saveTeacher({
      ...teacherData,
      association_id: profile?.association_id || undefined
    });
    setTeachers(prev => upsertById(prev, saved, sortByName));
  };

  const handleDeleteTeacher = async (id: string) => {
    await deleteTeacher(id);
    const affectedGroupIds = new Set(groups.filter(g => g.teacher_id === id).map(g => g.id));
    const removedEnrollmentIds = new Set(enrollments.filter(e => affectedGroupIds.has(e.group_id)).map(e => e.id));
    setTeachers(prev => prev.filter(t => t.id !== id));
    if (affectedGroupIds.size > 0) {
      setGroups(prev => prev.filter(g => !affectedGroupIds.has(g.id)));
      setEnrollments(prev => prev.filter(e => !affectedGroupIds.has(e.group_id)));
    }
    if (removedEnrollmentIds.size > 0) {
      setInvoiceItems(prev => prev.map(ii =>
        ii.enrollment_id && removedEnrollmentIds.has(ii.enrollment_id) ? { ...ii, enrollment_id: null } : ii
      ));
    }
  };

  const handleSaveGroup = async (groupData: Omit<Group, 'id'> & { id?: string }) => {
    const saved = await saveGroup({
      ...groupData,
      association_id: profile?.association_id || undefined
    });
    setGroups(prev => upsertById(prev, saved, sortByName));
  };

  const handleDeleteGroup = async (id: string) => {
    await deleteGroup(id);
    const removedEnrollmentIds = new Set(enrollments.filter(e => e.group_id === id).map(e => e.id));
    setGroups(prev => prev.filter(g => g.id !== id));
    setEnrollments(prev => prev.filter(e => e.group_id !== id));
    if (removedEnrollmentIds.size > 0) {
      setInvoiceItems(prev => prev.map(ii =>
        ii.enrollment_id && removedEnrollmentIds.has(ii.enrollment_id) ? { ...ii, enrollment_id: null } : ii
      ));
    }
  };

  const handleSaveStudent = async (studentData: Omit<Student, 'id'> & { id?: string }) => {
    const saved = await saveStudent({
      ...studentData,
      association_id: profile?.association_id || undefined
    });
    setStudents(prev => upsertById(prev, saved, sortByName));
    return saved;
  };

  const handleDeleteStudent = async (id: string) => {
    await deleteStudent(id);
    const removedInvoiceIds = new Set(invoices.filter(i => i.student_id === id).map(i => i.id));
    setStudents(prev => prev.filter(s => s.id !== id));
    setEnrollments(prev => prev.filter(e => e.student_id !== id));
    if (removedInvoiceIds.size > 0) {
      setInvoices(prev => prev.filter(i => !removedInvoiceIds.has(i.id)));
      setInvoiceItems(prev => prev.filter(ii => !removedInvoiceIds.has(ii.invoice_id)));
    }
  };

  const handleSaveEnrollment = async (enrollmentData: Omit<Enrollment, 'id'> & { id?: string }) => {
    const isNew = !enrollmentData.id;
    const saved = await saveEnrollment({
      ...enrollmentData,
      association_id: profile?.association_id || undefined
    });
    setEnrollments(prev => upsertById(prev, saved));

    if (isNew && saved) {
      // إنشاء فاتورة تلقائية عند التسجيل
      const invoiceDate = saved.start_date || new Date().toISOString().split('T')[0];
      const dueDate = saved.end_date || new Date().toISOString().split('T')[0];

      const savedInvoice = await saveInvoice({
        student_id: saved.student_id,
        total_amount: saved.price,
        paid_amount: saved.paid_amount || 0,
        payment_status: saved.payment_status || 'unpaid',
        invoice_date: invoiceDate,
        due_date: dueDate,
        association_id: profile?.association_id || undefined
      });
      setInvoices(prev => upsertById(prev, savedInvoice, sortByDateDesc('invoice_date')));

      if (savedInvoice) {
        const group = groups.find(g => g.id === saved.group_id);
        const lesson = lessons.find(l => l.id === saved.lesson_id);
        const desc = `اشتراك مادة ${lesson?.name || 'مادة دراسية'} - فوج ${group?.name || 'فوج دراسي'}`;

        const savedItem = await saveInvoiceItem({
          invoice_id: savedInvoice.id,
          enrollment_id: saved.id,
          description: desc,
          amount: saved.price,
          association_id: profile?.association_id || undefined
        });
        setInvoiceItems(prev => upsertById(prev, savedItem));
      }
    }
    return saved;
  };

  const handleDeleteEnrollment = async (id: string) => {
    // تنظيف الفواتير وبنودها المرتبطة بالاشتراك المحذوف
    const linkedItems = invoiceItems.filter(ii => ii.enrollment_id === id);
    const deletedItemIds = new Set<string>();
    const deletedInvoiceIds = new Set<string>();

    for (const item of linkedItems) {
      await deleteInvoiceItem(item.id);
      deletedItemIds.add(item.id);

      const remainingItems = invoiceItems.filter(
        ii => ii.invoice_id === item.invoice_id && !deletedItemIds.has(ii.id)
      );
      if (remainingItems.length === 0) {
        await deleteInvoice(item.invoice_id);
        deletedInvoiceIds.add(item.invoice_id);
      }
    }

    await deleteEnrollment(id);
    if (deletedItemIds.size > 0) {
      setInvoiceItems(prev => prev.filter(ii => !deletedItemIds.has(ii.id)));
    }
    if (deletedInvoiceIds.size > 0) {
      setInvoices(prev => prev.filter(i => !deletedInvoiceIds.has(i.id)));
    }
    setEnrollments(prev => prev.filter(e => e.id !== id));
  };

  const handleSaveInvoice = async (invoiceData: Omit<Invoice, 'id'> & { id?: string }) => {
    const saved = await saveInvoice({
      ...invoiceData,
      association_id: profile?.association_id || undefined
    });
    setInvoices(prev => upsertById(prev, saved, sortByDateDesc('invoice_date')));
    return saved;
  };

  const handleDeleteInvoice = async (id: string) => {
    await deleteInvoice(id);
    setInvoices(prev => prev.filter(i => i.id !== id));
    setInvoiceItems(prev => prev.filter(ii => ii.invoice_id !== id));
  };

  const handleSaveInvoiceItem = async (itemData: Omit<InvoiceItem, 'id'> & { id?: string }) => {
    const saved = await saveInvoiceItem({
      ...itemData,
      association_id: profile?.association_id || undefined
    });
    setInvoiceItems(prev => upsertById(prev, saved));
    return saved;
  };

  const handleSaveExpense = async (expenseData: Omit<Expense, 'id'> & { id?: string }) => {
    const saved = await saveExpense({
      ...expenseData,
      association_id: profile?.association_id || undefined
    });
    setExpenses(prev => upsertById(prev, saved, sortByDateDesc('date')));
  };

  const handleDeleteExpense = async (id: string) => {
    await deleteExpense(id);
    setExpenses(prev => prev.filter(e => e.id !== id));
  };

  const handleSaveAcademicLevel = async (levelData: Omit<AcademicLevel, 'id'> & { id?: string }) => {
    const saved = await saveAcademicLevel({
      ...levelData,
      association_id: profile?.association_id || undefined
    });
    setAcademicLevels(prev => upsertById(prev, saved, sortByName));
  };

  const handleDeleteAcademicLevel = async (id: string) => {
    await deleteAcademicLevel(id);
    setAcademicLevels(prev => prev.filter(l => l.id !== id));
    setGroups(prev => prev.map(g => g.level_id === id ? { ...g, level_id: undefined } : g));
  };

  const handleInitializeDefaultData = async () => {
    if (!profile?.association_id) return;
    setLoading(true);
    try {
      await initializeDefaultData(profile.association_id);
      await loadAllData();
    } catch (error) {
      console.error('فشلت تهيئة البيانات الافتراضية:', error);
      alert('حدث خطأ أثناء تهيئة البيانات الافتراضية.');
    } finally {
      setLoading(false);
    }
  };

  // تبديل العرض بين المكونات لمدير الجمعية
  const renderMainContent = () => {
    if (loading) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '16px' }}>
          <RefreshCw size={44} className="spin-animation" style={{ color: 'var(--primary-green)', animation: 'spin 1.5s linear infinite' }} />
          <p style={{ fontWeight: 'bold', color: 'var(--text-muted)' }}>جاري تحميل البيانات وتحديث الحسابات...</p>
        </div>
      );
    }

    switch (view) {
      case 'dashboard':
        return (
          <Dashboard 
            students={students}
            teachers={teachers}
            groups={groups}
            lessons={lessons}
            academicLevels={academicLevels}
            enrollments={enrollments}
            expenses={expenses}
            setView={setView}
            onInitDefaultData={handleInitializeDefaultData}
          />
        );
      case 'lessons':
        return (
          <LessonsManager 
            lessons={lessons}
            onSave={handleSaveLesson}
            onDelete={handleDeleteLesson}
          />
        );
      case 'teachers':
        return (
          <TeachersManager 
            teachers={teachers}
            groups={groups}
            lessons={lessons}
            enrollments={enrollments}
            students={students}
            onSave={handleSaveTeacher}
            onDelete={handleDeleteTeacher}
          />
        );
      case 'groups':
        return (
          <GroupsManager 
            groups={groups}
            teachers={teachers}
            lessons={lessons}
            enrollments={enrollments}
            students={students}
            academicLevels={academicLevels}
            onSave={handleSaveGroup}
            onDelete={handleDeleteGroup}
          />
        );
      case 'students':
        return (
          <StudentsManager 
            students={students}
            groups={groups}
            lessons={lessons}
            enrollments={enrollments}
            invoices={invoices}
            invoiceItems={invoiceItems}
            academicLevels={academicLevels}
            teachers={teachers}
            onSaveStudent={handleSaveStudent}
            onDeleteStudent={handleDeleteStudent}
            onSaveEnrollment={handleSaveEnrollment}
            onDeleteEnrollment={handleDeleteEnrollment}
            onSaveInvoice={handleSaveInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onSaveInvoiceItem={handleSaveInvoiceItem}
          />
        );
            case 'attendance':
        return (
          <AttendanceManager 
            groups={groups}
            teachers={teachers}
            lessons={lessons}
            enrollments={enrollments}
            students={students}
            academicLevels={academicLevels}
            associationName={profile?.association?.name}
            associationId={profile?.association_id || undefined}
          />
        );
      case 'levels':
        return (
          <LevelsManager 
            levels={academicLevels}
            onSave={handleSaveAcademicLevel}
            onDelete={handleDeleteAcademicLevel}
          />
        );
      case 'expenses':
        return (
          <ExpensesManager 
            expenses={expenses}
            teachers={teachers}
            groups={groups}
            lessons={lessons}
            enrollments={enrollments}
            students={students}
            onSaveExpense={handleSaveExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        );
      default:
        return <div>الصفحة غير موجودة</div>;
    }
  };

  // شاشة الانتظار للتحقق من الجلسة
  if (authLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: '16px', backgroundColor: '#f4f8f7', direction: 'rtl', fontFamily: 'Cairo, sans-serif' }}>
        <RefreshCw size={50} className="spin-animation" style={{ color: '#0d9488', animation: 'spin 1.2s linear infinite' }} />
        <p style={{ fontWeight: 'bold', color: '#64748b', fontFamily: 'Cairo, sans-serif' }}>جاري التحقق من الصلاحيات والاتصال الآمن...</p>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  // شاشة خطأ الاتصال بالخادم مع زر إعادة المحاولة (لا تحوّل المستخدم زيفاً لشاشة الدخول)
  if (authError) {
    return (
      <div style={styles.expiredContainer}>
        <div style={styles.expiredCard}>
          <div style={styles.expiredIconWrapper}>
            <RefreshCw size={32} style={{ color: '#dc2626' }} />
          </div>
          <h1 style={styles.expiredTitle}>تعذر الاتصال بالخادم</h1>
          <p style={styles.expiredText}>{authError}</p>
          <button onClick={checkAuth} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px' }}>
            <RefreshCw size={16} />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      </div>
    );
  }

  // شاشة الحساب المعلّق (نفس نمط شاشة انتهاء الفترة التجريبية)
  if (isSuspended) {
    return (
      <div style={styles.expiredContainer}>
        <div style={styles.expiredCard}>
          <div style={styles.expiredIconWrapper}>
            <ShieldAlert size={36} style={{ color: '#dc2626' }} />
          </div>
          <h1 style={styles.expiredTitle}>حساب المركز معطل حالياً</h1>
          <p style={styles.expiredText}>
            تم تعليق هذا الحساب مؤقتاً. يرجى التواصل مع إدارة المنصة لإعادة التفعيل.
          </p>
          <button
            onClick={() => {
              setIsSuspended(false);
              setAuthError(null);
              setShowLogin(true);
            }}
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
          >
            <span>العودة لتسجيل الدخول</span>
          </button>
        </div>
      </div>
    );
  }

  const isTrialExpired = (): boolean => isAssociationExpired(profile);

  // إذا لم يسجل المستخدم دخوله، أظهر الصفحة التعريفية أو بوابة الدخول الموحدة
  if (!profile) {
    if (showLogin) {
      return (
        <AuthManager 
          onLoginSuccess={(p) => {
            setIsSuspended(false);
            setProfile(p);
          }}
          onSuspended={() => {
            setProfile(null);
            setAuthError(null);
            setAuthLoading(false);
            setIsSuspended(true);
          }}
          onBackToHome={() => setShowLogin(false)} 
        />
      );
    }
    return (
      <LandingPage 
        onOpenLogin={() => setShowLogin(true)} 
      />
    );
  }

  // إذا كان المستخدم مطور (Super Admin)، أظهر لوحة تحكم الجمعيات
  if (profile.role === 'super_admin') {
    return <SuperAdminPanel currentProfile={profile} onLogout={handleLogout} />;
  }

  // إذا انتهت الفترة التجريبية للجمعية، أظهر شاشة التنبيه المنسقة
  if (profile.role === 'association_admin' && isTrialExpired()) {
    return (
      <div style={styles.expiredContainer}>
        <div style={styles.expiredCard}>
          <div style={styles.expiredIconWrapper}>
            <Wallet size={36} style={{ color: '#dc2626' }} />
          </div>
          <h1 style={styles.expiredTitle}>انتهت الفترة التجريبية</h1>
          <p style={styles.expiredText}>
            عذراً، لقد انتهت الفترة التجريبية المخصصة لمركز <strong>"{profile.association?.name}"</strong>.
          </p>
          <p style={styles.expiredSubtext}>
            يرجى التواصل مع مطور المنصة لتفعيل الحساب وتمديد الاشتراك.
          </p>
          <div style={styles.expiredContactBox}>
            <div>البريد الإلكتروني للمطور: admin@alhidaya.com</div>
          </div>
          <button onClick={handleLogoutClick} style={styles.expiredBtn}>
            <LogOut size={16} />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    );
  }

  // إذا كان مستخدم جمعية عادي (Association Admin)، أظهر واجهة الإدارة العادية
  return (
    <div className="app-container">
      {/* الشريط الجانبي (Sidebar) */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <Sparkles size={24} />
          </div>
          <div className="sidebar-logo-text">
            <h1>{profile.association?.name || 'مركز الدعم الدراسي'}</h1>
            <p>لوحة إدارة المركز</p>
          </div>
        </div>

        <nav style={{ flexGrow: 1 }}>
          <ul className="sidebar-menu">
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'dashboard' ? 'active' : ''}`}
                onClick={() => setView('dashboard')}
              >
                <LayoutDashboard size={20} />
                <span>لوحة التحكم</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'levels' ? 'active' : ''}`}
                onClick={() => setView('levels')}
              >
                <Sliders size={20} />
                <span>المستويات والتخصصات</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'lessons' ? 'active' : ''}`}
                onClick={() => setView('lessons')}
              >
                <BookOpen size={20} />
                <span>إدارة المواد الدراسية</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'teachers' ? 'active' : ''}`}
                onClick={() => setView('teachers')}
              >
                <GraduationCap size={20} />
                <span>إدارة الأساتذة</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'groups' ? 'active' : ''}`}
                onClick={() => setView('groups')}
              >
                <Layers size={20} />
                <span>إدارة الأفواج الدراسية</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'students' ? 'active' : ''}`}
                onClick={() => setView('students')}
              >
                <Users size={20} />
                <span>إدارة التلاميذ</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'attendance' ? 'active' : ''}`}
                onClick={() => setView('attendance')}
              >
                <UserCheck size={20} />
                <span>تسجيل الغياب والحضور</span>
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-item-btn ${view === 'expenses' ? 'active' : ''}`}
                onClick={() => setView('expenses')}
              >
                <Wallet size={20} />
                <span>النفقات والمالية</span>
              </button>
            </li>
            
            {/* زر تسجيل الخروج لمدير الجمعية */}
            <li style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
              <button 
                className="sidebar-item-btn"
                onClick={handleLogoutClick}
                style={{ color: 'var(--color-danger)' }}
              >
                <LogOut size={20} />
                <span>تسجيل الخروج</span>
              </button>
            </li>
          </ul>
        </nav>

        <div className="sidebar-footer">
          <p style={{ fontWeight: 'bold', color: 'var(--primary-green)' }}>{profile.name}</p>
          <p style={{ fontSize: '0.65rem', color: 'var(--text-light)', marginTop: '2px' }}>
            {isSupabaseConfigured ? 'متصل بقاعدة Supabase' : 'تخزين محلي نشط'}
          </p>
        </div>
      </aside>

      {/* منطقة العرض الرئيسية */}
      <main className="main-content">
        {profile.role === 'association_admin' && (
          <div className="subscription-banner">
            <div className="subscription-info">
              <span className="subscription-label">نوع الاشتراك:</span>
              {profile.association?.trial_ends_at ? (
                (() => {
                  const endDate = new Date(profile.association.trial_ends_at);
                  const now = new Date();
                  const diffTime = endDate.getTime() - now.getTime();
                  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                  const formattedDate = endDate.toLocaleDateString('ar-EG', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  });
                  return (
                    <div className="subscription-badge-trial">
                      <span className="pulse-dot"></span>
                      <span>فترة تجريبية (متبقي {diffDays} يوم - ينتهي في {formattedDate})</span>
                    </div>
                  );
                })()
              ) : (
                <div className="subscription-badge-unlimited">
                  <Sparkles size={14} style={{ marginLeft: '6px' }} />
                  <span>اشتراك مفتوح غير محدود</span>
                </div>
              )}
            </div>
            <div className="association-meta">
              <span>المركز: <strong>{profile.association?.name}</strong></span>
            </div>
          </div>
        )}
        {renderMainContent()}
      </main>
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  expiredContainer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    width: '100vw',
    backgroundColor: '#f4f8f7',
    direction: 'rtl',
    fontFamily: 'Cairo, sans-serif',
    position: 'fixed',
    top: 0,
    left: 0,
    zIndex: 9999,
  },
  expiredCard: {
    width: '100%',
    maxWidth: '480px',
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '40px 32px',
    boxShadow: '0 10px 25px rgba(0, 0, 0, 0.05)',
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: '20px',
  },
  expiredIconWrapper: {
    width: '64px',
    height: '64px',
    backgroundColor: '#fef2f2',
    borderRadius: '9999px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiredTitle: {
    fontSize: '1.4rem',
    fontWeight: '800',
    color: '#dc2626',
    margin: 0,
  },
  expiredText: {
    fontSize: '0.95rem',
    color: '#334155',
    margin: 0,
    lineHeight: '1.6',
  },
  expiredSubtext: {
    fontSize: '0.85rem',
    color: '#64748b',
    margin: 0,
  },
  expiredContactBox: {
    backgroundColor: '#f8fafc',
    padding: '12px 20px',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    fontSize: '0.85rem',
    fontWeight: '600',
    color: '#0f172a',
  },
  expiredBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    width: '100%',
    padding: '12px',
    backgroundColor: '#f1f5f9',
    color: '#475569',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.9rem',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
};
