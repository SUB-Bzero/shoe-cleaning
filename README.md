<<<<<<< HEAD
# LEEBROWN CLEANIT - Professional Laundry & Dry Cleaning Platform

A high-performance, full-stack web application designed for a premium laundry and shoe-cleaning service in Pretoria. This project showcases a modern, responsive user experience coupled with a robust administrative backend.

## 🔗 Links
- **Repository**: [https://github.com/SUB-Bzero/shoe-cleaning](https://github.com/SUB-Bzero/shoe-cleaning)

## 🚀 Key Features

### User-Facing
- **Dynamic Booking System**: A multi-step booking wizard with support for both drop-off and pickup/delivery services.
- **Real-Time Order Tracking**: Customers receive a unique tracking code to monitor their garment status live, powered by Firebase Firestore.
- **Subscribe & Save**: Integration with Google Authentication allowing customers to manage loyalty discounts and subscription preferences.
- **Review System**: Integrated customer feedback loop allowing users to leave ratings and testimonials.
- **Responsive Design**: Mobile-first architecture using Tailwind CSS, ensuring a seamless experience across all devices.
- **Offline Resiliency**: Implemented local caching strategies to ensure critical business data and settings are available even with intermittent connectivity.

### Administrative Portal
- **Business Dashboard**: A comprehensive view of daily schedules, including specialized filters for pickups, drop-offs, and unpaid orders.
- **Bulk Order Management**: Efficiently update order statuses (New, In Progress, Ready, Completed) and payment states across multiple records simultaneously.
- **Customer Engagement**: One-click communication triggers for WhatsApp and Email updates using pre-filled dynamic templates.
- **Dynamic Website Control**: Real-time management of public contact details and social media visibility without requiring code redeployments.
- **Review Moderation**: A dedicated workflow for approving, featuring, or hiding customer reviews.

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Vite 7
- **Styling**: Tailwind CSS (v4)
- **Backend/Database**: Firebase Firestore (Real-time DB)
- **Authentication**: Firebase Auth (Google & Email/Password providers)
- **Icons**: Lucide React
- **Build Tooling**: Vite + Vite Single File Plugin (optimized for portable, high-performance delivery)

## 🏗️ Engineering Highlights

- **Custom Hooks**: Developed reusable logic for UI interactions, such as `useInView` for scroll-triggered animations.
- **State Management**: Orchestrated complex application states using React Hooks (`useMemo`, `useEffect`) and Firebase listeners for zero-latency updates.
- **Security**: Implemented a whitelist-based admin access control system on the frontend, reinforced by Firebase security rules.
- **Clean Code**: Adherence to TypeScript best practices, ensuring type safety across the entire data flow from Firestore to the UI components.
- **Architectural Decisions**: Utilized a Single File build strategy to ensure the application remains portable and easily deployable across various hosting environments without complex asset mapping.

## 📂 Project Structure

```text
src/
├── components/        # Reusable UI components (Icons, Modals, etc.)
├── lib/               # Firebase configuration and initialization
├── pages/             # Major route components (Home, Admin, Pricing, etc.)
├── App.tsx            # Main application logic and routing
├── main.tsx           # Entry point
└── index.css          # Global styles and Tailwind configuration
```

## ⚙️ Getting Started

### Prerequisites
- Node.js (v18+)
- npm or yarn

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/SUB-Bzero/shoe-cleaning.git
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure Firebase:
   Create a `.env` file in the root directory and add your Firebase configuration:
   ```env
   VITE_FIREBASE_API_KEY=your_key
   VITE_FIREBASE_AUTH_DOMAIN=your_domain
   VITE_FIREBASE_PROJECT_ID=your_id
   VITE_FIREBASE_STORAGE_BUCKET=your_bucket
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   VITE_FIREBASE_APP_ID=your_app_id
   ```
4. Run the development server:
   ```bash
   npm run dev
   ```

---

## 📧 Contact

**Developer**: [SUB-Bzero](https://github.com/SUB-Bzero)  
**Project Link**: [https://github.com/SUB-Bzero/shoe-cleaning](https://github.com/SUB-Bzero/shoe-cleaning)
=======
# shoe-cleaning
>>>>>>> 1833d302ee49be11ea6cd3e1aeadec01facc97f7
