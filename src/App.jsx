import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import EmployeeDashboard from "./pages/employeeDashboard";
import Home from "./pages/Home";
import Auth from "./pages/Auth";
import ManagerDashboard from "./pages/ManagerDashboard";
import AddUser from "./AddUser";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={<Auth />} />

        <Route path="/dashboard" element={<ManagerDashboard />} />

        <Route path="/employee-dashboard" element={<EmployeeDashboard />} />

        <Route path="/add-user" element={<AddUser />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
