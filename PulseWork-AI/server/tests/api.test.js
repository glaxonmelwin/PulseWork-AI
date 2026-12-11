import { test } from "node:test";
import assert from "node:assert/strict";

const BASE_URL = "http://localhost:5000/api";
const ORIGIN = "http://localhost:5173";

const MANAGER = {
  email: process.env.TEST_MANAGER_EMAIL,
  password: process.env.TEST_MANAGER_PASSWORD,
  role: "manager",
};

const EMPLOYEE = {
  email: process.env.TEST_EMPLOYEE_EMAIL,
  password: process.env.TEST_EMPLOYEE_PASSWORD,
  role: "employee",
};

async function request(endpoint, method = "GET", body = null, cookie = "") {
  const start = performance.now();

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json().catch(() => null);

  return {
    status: response.status,
    data,
    cookie: response.headers.get("set-cookie")?.split(";")[0] || "",
    time: Math.round(performance.now() - start),
  };
}

function check(result, expected) {
  console.log(
    `Expected: ${expected} | Actual: ${result.status} | ${result.time}ms`,
  );

  assert.equal(result.status, expected);
}

async function login(account) {
  const result = await request("/users/login", "POST", account);

  assert.equal(result.status, 200, "Test account login failed");
  assert.ok(result.cookie, "Session cookie missing");

  return result.cookie;
}

// =====================================
// SERVER HEALTH
// =====================================

test("HEALTH-01: Backend health check", async () => {
  const result = await request("/health");

  check(result, 200);
  assert.equal(result.data.status, "ok");
});

// =====================================
// AUTHENTICATION
// =====================================

test("AUTH-01: Manager login", async () => {
  const result = await request("/users/login", "POST", MANAGER);

  check(result, 200);
  assert.equal(result.data.user.role, "manager");
  assert.ok(result.cookie);
});

test("AUTH-02: Employee login", async () => {
  const result = await request("/users/login", "POST", EMPLOYEE);

  check(result, 200);
  assert.equal(result.data.user.role, "employee");
});

test("AUTH-03: Incorrect password", async () => {
  const result = await request("/users/login", "POST", {
    ...MANAGER,
    password: "IncorrectPassword",
  });

  check(result, 401);
});

test("AUTH-04: Unregistered user", async () => {
  const result = await request("/users/login", "POST", {
    email: `unknown-${Date.now()}@example.com`,
    password: "Unknown@2026Test",
    role: "employee",
  });

  check(result, 401);
});

test("AUTH-05: Missing login fields", async () => {
  const result = await request("/users/login", "POST", {});

  check(result, 400);
});

test("AUTH-06: Invalid email", async () => {
  const result = await request("/users/login", "POST", {
    email: "invalid-email",
    password: "Password@2026Test",
    role: "manager",
  });

  check(result, 400);
});

// =====================================
// AUTHORIZATION
// =====================================

test("SEC-01: Access profile without login", async () => {
  check(await request("/users/me"), 401);
});

test("SEC-02: Access tasks without login", async () => {
  check(await request("/tasks"), 401);
});

test("SEC-03: Access projects without login", async () => {
  check(await request("/projects"), 401);
});

test("SEC-04: Invalid authentication cookie", async () => {
  const result = await request(
    "/users/me",
    "GET",
    null,
    "pulsework_token=invalid-token",
  );

  check(result, 401);
});

test("SEC-05: NoSQL injection input", async () => {
  const result = await request("/users/login", "POST", {
    email: { $ne: null },
    password: { $ne: null },
    role: "manager",
  });

  check(result, 400);
});

// =====================================
// MANAGER AND EMPLOYEE OPERATIONS
// =====================================

test("MANAGER-01: Manager operations", async (t) => {
  const cookie = await login(MANAGER);

  await t.test("View user list", async () => {
    const result = await request("/users/all", "GET", null, cookie);

    check(result, 200);
    assert.ok(Array.isArray(result.data));
  });

  await t.test("View manager profile", async () => {
    check(await request("/users/profile", "GET", null, cookie), 200);
  });

  await t.test("View projects", async () => {
    check(await request("/projects", "GET", null, cookie), 200);
  });

  await t.test("View tasks", async () => {
    check(await request("/tasks", "GET", null, cookie), 200);
  });

  await t.test("Logout", async () => {
    check(await request("/users/logout", "POST", null, cookie), 200);
  });

  await t.test("Reuse expired session after logout", async () => {
    check(await request("/users/me", "GET", null, cookie), 401);
  });
});

test("EMPLOYEE-01: Employee permission checks", async (t) => {
  const cookie = await login(EMPLOYEE);

  await t.test("View own profile", async () => {
    check(await request("/users/me", "GET", null, cookie), 200);
  });

  await t.test("View assigned tasks", async () => {
    check(await request("/tasks", "GET", null, cookie), 200);
  });

  await t.test("Cannot create employee", async () => {
    check(await request("/users/employees", "POST", {}, cookie), 403);
  });

  await t.test("Cannot create project", async () => {
    check(await request("/projects", "POST", {}, cookie), 403);
  });

  await t.test("Cannot create task", async () => {
    check(await request("/tasks", "POST", {}, cookie), 403);
  });

  await t.test("Employee logout", async () => {
    check(await request("/users/logout", "POST", null, cookie), 200);
  });
});
