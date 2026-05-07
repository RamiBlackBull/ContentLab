export function setToken(token: string) {
  localStorage.setItem("contentlab_token", token);
}

export function getToken(): string | null {
  return localStorage.getItem("contentlab_token");
}

export function removeToken() {
  localStorage.removeItem("contentlab_token");
}

export function setAdminToken(token: string) {
  localStorage.setItem("contentlab_admin_token", token);
}

export function getAdminToken(): string | null {
  return localStorage.getItem("contentlab_admin_token");
}

export function removeAdminToken() {
  localStorage.removeItem("contentlab_admin_token");
}

export function getAuthToken(): string | null {
  if (window.location.pathname.startsWith("/admin")) {
    return getAdminToken();
  }
  return getToken();
}
