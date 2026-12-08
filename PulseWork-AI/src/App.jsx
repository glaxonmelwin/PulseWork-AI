import {useEffect,useState} from "react";
import {api} from "./api";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import EmployeeDashboard from "./pages/employeeDashboard";
import Home from "./pages/Home";
import Auth from "./pages/Auth";
import ManagerDashboard from "./pages/ManagerDashboard";
import AddUser from "./AddUser";

function Guard({role,children}){const [state,setState]=useState(null);useEffect(()=>{api('users/me').then(({user})=>{sessionStorage.setItem('pulseworkUser',user.email);sessionStorage.setItem('pulseworkRole',user.role);setState(user.role);}).catch(()=>setState('none'));},[]);if(state===null)return <p>Checking session…</p>;return state===role?children:<Navigate to={state==='manager'?'/dashboard':state==='employee'?'/employee-dashboard':'/login'} replace/>;}
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={<Auth />} />

        <Route path="/dashboard" element={<Guard role="manager"><ManagerDashboard /></Guard>} />

        <Route path="/employee-dashboard" element={<Guard role="employee"><EmployeeDashboard /></Guard>} />

        <Route path="/add-user" element={<Navigate to="/dashboard" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
