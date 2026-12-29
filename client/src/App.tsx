import { Routes, Route, useLocation, Navigate } from 'react-router-dom'
import { useEffect, lazy, Suspense } from 'react'
import { useRentalModelBookingLinks } from './hooks/useRentalModelBookingLinks'
import { Toaster } from 'react-hot-toast'
import Layout from './components/layout/Layout'
import FloatingActions from './components/FloatingActions'
import CookieBanner from './components/CookieBanner'
import HomePage from './pages/HomePage'
import redirects from './content/redirects.json'


// Lazy loading для неосновных страниц
const EquipmentDetailsPage = lazy(() => import('./pages/EquipmentDetailsPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const ContactPage = lazy(() => import('./pages/ContactPage'))
const DeliveryPage = lazy(() => import('./pages/DeliveryPage'))
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'))
const ReturnPolicyPage = lazy(() => import('./pages/ReturnPolicyPage'))
const CookiePolicyPage = lazy(() => import('./pages/CookiePolicyPage'))
const TermsOfServicePage = lazy(() => import('./pages/TermsOfServicePage'))
const OfferPage = lazy(() => import('./pages/OfferPage'))
const RequisitesPage = lazy(() => import('./pages/RequisitesPage'))
const FAQPage = lazy(() => import('./pages/FAQPage'))
const SitemapPage = lazy(() => import('./pages/SitemapPage'))
const RentalProcessPage = lazy(() => import('./pages/RentalProcessPage'))
const SelfPickupPostamatPage = lazy(() => import('./pages/SelfPickupPostamatPage'))
const OfficeRentalPage = lazy(() => import('./pages/OfficeRentalPage'))
const MonthlyRentalPage = lazy(() => import('./pages/MonthlyRentalPage'))
const EventEquipmentRentalPage = lazy(() => import('./pages/EventEquipmentRentalPage'))
const SelfServiceBookingPage = lazy(() => import('./pages/SelfServiceBookingPage'))
const BookingSuccessPage = lazy(() => import('./pages/BookingSuccessPage'))
// RentAdmin pages
const RentAdminLoginPage = lazy(() => import('./pages/admin/LoginPage'))
const RentAdminSchedulePage = lazy(() => import('./pages/admin/SchedulePage'))
const RentAdminRentalsPage = lazy(() => import('./pages/admin/RentalsPage'))
const RentAdminSiteBookingsPage = lazy(() => import('./pages/admin/SiteBookingsPage'))
const RentAdminCustomersPage = lazy(() => import('./pages/admin/CustomersPage'))
const RentAdminFinancesPage = lazy(() => import('./pages/admin/FinancesPage'))
const RentAdminEquipmentPage = lazy(() => import('./pages/admin/EquipmentPage'))
const SitePricesPage = lazy(() => import('./pages/admin/SitePricesPage'))
const BookingFunnelPage = lazy(() => import('./pages/admin/BookingFunnelPage'))
const AdminLayout = lazy(() => import('./components/admin/Layout'))

// Посадочные страницы категорий
const CategoryPylesosyPage = lazy(() => import('./pages/CategoryPylesosyPage'))
const CategoryCamerasPage = lazy(() => import('./pages/CategoryCamerasPage'))
const CategoryAudioPage = lazy(() => import('./pages/CategoryAudioPage'))
const ConstructionVacuumAfterRenovationPage = lazy(() => import('./pages/ConstructionVacuumAfterRenovationPage'))
const WashingVacuumSofaCarpetPage = lazy(() => import('./pages/WashingVacuumSofaCarpetPage'))
const InterviewMicrophoneRentalPage = lazy(() => import('./pages/InterviewMicrophoneRentalPage'))
const PartySpeakerRentalPage = lazy(() => import('./pages/PartySpeakerRentalPage'))
const KaraokeKitRentalPage = lazy(() => import('./pages/KaraokeKitRentalPage'))
const SteamCleanerKitchenBathroomPage = lazy(() => import('./pages/SteamCleanerKitchenBathroomPage'))

// Блог
const BlogPage = lazy(() => import('./pages/BlogPage'))
const BlogArticlePage = lazy(() => import('./pages/BlogArticlePage'))
const AdminArticlesPage = lazy(() => import('./pages/admin/ArticlesPage'))

// Ячейки постомата
const LockersPage = lazy(() => import('./pages/admin/LockersPage'))

// Настройка офисов
const OfficesPage = lazy(() => import('./pages/admin/OfficesPage'))

// Управление пользователями (суперадмин)
const UsersPage = lazy(() => import('./pages/admin/UsersPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const RentalAgreementPage = lazy(() => import('./pages/RentalAgreementPage'))

// Компонент загрузки
const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
  </div>
)

// Старые адреса из content/redirects.json: сохраняем query (UTM) и hash при переходе на новый путь.
function PermanentRedirect({ to }: { to: string }) {
  const location = useLocation()
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />
}

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

function App() {
  const location = useLocation()
  const isAdminRoute = location.pathname.startsWith('/admin')
  const isEquipmentRoute = location.pathname.startsWith('/equipment/')
  useRentalModelBookingLinks(!isAdminRoute)

  return (
    <>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#363636',
            color: '#fff',
            padding: '16px',
            borderRadius: '8px',
          },
          success: {
            duration: 3000,
            iconTheme: {
              primary: '#10b981',
              secondary: '#fff',
            },
          },
          error: {
            duration: 4000,
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />
      <ScrollToTop />
      {!isAdminRoute && !isEquipmentRoute && <FloatingActions />}
      {!isAdminRoute && <CookieBanner />}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Admin routes without layout */}
          <Route path="/admin" element={<Navigate to="/admin/rentals" replace />} />
          <Route path="/admin/login" element={<Navigate to="/admin/rent/login" replace />} />
          <Route path="/admin/dashboard" element={<Navigate to="/admin/equipment" replace />} />

          {/* RentAdmin routes */}
          <Route path="/admin/rent/login" element={<RentAdminLoginPage />} />
          <Route path="/admin/schedule" element={<AdminLayout><RentAdminSchedulePage /></AdminLayout>} />
          <Route path="/admin/rentals" element={<AdminLayout><RentAdminRentalsPage /></AdminLayout>} />
          <Route path="/admin/bookings" element={<AdminLayout><RentAdminSiteBookingsPage /></AdminLayout>} />
          <Route path="/admin/customers" element={<AdminLayout><RentAdminCustomersPage /></AdminLayout>} />
          <Route path="/admin/equipment" element={<AdminLayout><RentAdminEquipmentPage /></AdminLayout>} />
          <Route path="/admin/site-prices" element={<AdminLayout><SitePricesPage /></AdminLayout>} />
          <Route path="/admin/booking-funnel" element={<AdminLayout><BookingFunnelPage /></AdminLayout>} />
          <Route path="/admin/finances" element={<AdminLayout><RentAdminFinancesPage /></AdminLayout>} />
          <Route path="/admin/lockers" element={<AdminLayout><LockersPage /></AdminLayout>} />
          <Route path="/admin/offices" element={<AdminLayout><OfficesPage /></AdminLayout>} />
          <Route path="/admin/users" element={<AdminLayout><UsersPage /></AdminLayout>} />
          <Route path="/admin/articles" element={<AdminLayout><AdminArticlesPage /></AdminLayout>} />

          {/* Public routes with layout */}
          <Route path="/*" element={
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/equipment/:id" element={<EquipmentDetailsPage />} />

                {/* Посадочные страницы категорий */}
                <Route path="/arenda-pylesosov-moskva" element={<CategoryPylesosyPage />} />
                <Route path="/arenda-gopro-moskva" element={<CategoryCamerasPage />} />
                <Route path="/arenda-audiooborudovaniya-moskva" element={<CategoryAudioPage />} />
                <Route path="/arenda-stroitelnogo-pylesosa-posle-remonta-moskva" element={<ConstructionVacuumAfterRenovationPage />} />
                <Route path="/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva" element={<WashingVacuumSofaCarpetPage />} />
                <Route path="/arenda-mikrofona-dlya-intervyu-moskva" element={<InterviewMicrophoneRentalPage />} />
                <Route path="/arenda-kolonki-dlya-vecherinki-moskva" element={<PartySpeakerRentalPage />} />
                <Route path="/arenda-karaoke-komplekta-moskva" element={<KaraokeKitRentalPage />} />
                <Route path="/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva" element={<SteamCleanerKitchenBathroomPage />} />
                {Object.entries(redirects).map(([from, to]) => (
                  <Route key={from} path={from} element={<PermanentRedirect to={to} />} />
                ))}

                {/* Блог */}
                <Route path="/blog" element={<BlogPage />} />
                <Route path="/blog/:slug" element={<BlogArticlePage />} />

                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/delivery" element={<DeliveryPage />} />
                <Route path="/booking" element={<SelfServiceBookingPage />} />
                <Route path="/booking/success" element={<BookingSuccessPage />} />
                <Route path="/kak-prohodit-arenda-tehniki" element={<RentalProcessPage />} />
                <Route path="/samovyvoz-24-7-postamat" element={<SelfPickupPostamatPage />} />
                <Route path="/arenda-tehniki-na-mesyac-moskva" element={<MonthlyRentalPage />} />
                <Route path="/arenda-tehniki-u-metro-volzhskaya-kuzminki" element={<OfficeRentalPage officeId="office-volzhskaya" />} />
                <Route path="/arenda-tehniki-u-metro-dinamo" element={<OfficeRentalPage officeId="office-dinamo" />} />
                <Route path="/arenda-tehniki-dlya-meropriyatiya-moskva" element={<EventEquipmentRentalPage />} />
                <Route path="/privacy" element={<PrivacyPolicyPage />} />
                <Route path="/return-policy" element={<ReturnPolicyPage />} />
                <Route path="/cookies" element={<CookiePolicyPage />} />
                <Route path="/terms" element={<TermsOfServicePage />} />
                <Route path="/offer" element={<OfferPage />} />
                <Route path="/requisites" element={<RequisitesPage />} />
                <Route path="/faq" element={<FAQPage />} />
                <Route path="/sitemap" element={<SitemapPage />} />
                <Route path="/rental-agreement" element={<RentalAgreementPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Layout>
          } />
        </Routes>
      </Suspense>
    </>
  )
}

export default App
