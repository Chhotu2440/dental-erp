import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import TrackOrderPage from './pages/TrackOrderPage';
import BrandsPage from './pages/BrandsPage';
import ClinicsPage from './pages/ClinicsPage';
import StudentKitsPage from './pages/StudentKitsPage';
import WishlistPage from './pages/WishlistPage';
import CustomerAccountPage from './pages/CustomerAccountPage';
import AdminLoginPage from './pages/admin/AdminLoginPage';
import AdminPortal from './pages/admin/AdminPortal';

function StorefrontShell({ children }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <Routes>
          <Route path="/" element={<StorefrontShell><HomePage /></StorefrontShell>} />
          <Route path="/shop" element={<StorefrontShell><ShopPage /></StorefrontShell>} />
          <Route path="/product/:slug" element={<StorefrontShell><ProductDetailPage /></StorefrontShell>} />
          <Route path="/cart" element={<StorefrontShell><CartPage /></StorefrontShell>} />
          <Route path="/checkout" element={<StorefrontShell><CheckoutPage /></StorefrontShell>} />
          <Route path="/track-order" element={<StorefrontShell><TrackOrderPage /></StorefrontShell>} />
          <Route path="/brands" element={<StorefrontShell><BrandsPage /></StorefrontShell>} />
          <Route path="/clinics-and-hospitals" element={<StorefrontShell><ClinicsPage /></StorefrontShell>} />
          <Route path="/student-kits" element={<StorefrontShell><StudentKitsPage /></StorefrontShell>} />
          <Route path="/wishlist" element={<StorefrontShell><WishlistPage /></StorefrontShell>} />
          <Route path="/account" element={<StorefrontShell><CustomerAccountPage /></StorefrontShell>} />
          <Route path="/admin/login" element={<StorefrontShell><AdminLoginPage /></StorefrontShell>} />
          <Route path="/admin/*" element={<AdminPortal />} />
        </Routes>
      </StoreProvider>
    </BrowserRouter>
  );
}
