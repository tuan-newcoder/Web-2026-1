/*
  Chế độ dự phòng chỉ chạy khi React CDN không tải được (ví dụ: DNS/CDN bị chặn).
  Bản React trong index.html vẫn là luồng chạy chính theo yêu cầu bài tập.
*/
(() => {
  "use strict";

  const fallbackUsers = [
    {
      id: "sample-01",
      name: "Người dùng mẫu 01",
      username: "mau01",
      email: "mau01@example.test",
      phone: "0900 000 001",
      website: "example.test",
      address: { street: "Đường mẫu", suite: "Số 01", city: "Hồ Chí Minh" },
    },
    {
      id: "sample-02",
      name: "Người dùng mẫu 02",
      username: "mau02",
      email: "mau02@example.test",
      phone: "0900 000 002",
      website: "example.test",
      address: { street: "Đường mẫu", suite: "Số 02", city: "Đà Nẵng" },
    },
    {
      id: "sample-03",
      name: "Người dùng mẫu 03",
      username: "mau03",
      email: "mau03@example.test",
      phone: "0900 000 003",
      website: "example.test",
      address: { street: "Đường mẫu", suite: "Số 03", city: "Hà Nội" },
    },
  ];

  function cloneUser(user) {
    return { ...user, address: { ...user.address } };
  }

  function emptyUser() {
    return {
      name: "",
      username: "",
      email: "",
      phone: "",
      website: "",
      address: { street: "", suite: "", city: "" },
    };
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `local-${window.crypto.randomUUID()}`;
    }

    return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"]/g, (character) => {
      const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
      return entities[character];
    });
  }

  function bootFallback() {
    if (window.__reactCrudMounted) {
      return;
    }

    const root = document.getElementById("root");
    if (!root) {
      return;
    }

    const state = {
      users: fallbackUsers.map(cloneUser),
      keyword: "",
      dialog: null,
      notice: "React CDN không truy cập được. Ứng dụng đang chạy bằng chế độ cục bộ với dữ liệu mẫu.",
    };

    function searchUsers() {
      const keyword = state.keyword.trim().toLocaleLowerCase("vi");
      if (!keyword) {
        return state.users;
      }

      return state.users.filter((user) => {
        const content = [user.name, user.username, user.email, user.address.city]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("vi");
        return content.includes(keyword);
      });
    }

    function input(label, name, value, type = "text", required = false) {
      return `<label>${label}<input name="${name}" type="${type}" value="${escapeHtml(value)}"${required ? " required" : ""} /></label>`;
    }

    function formMarkup(user, submitLabel) {
      return `
        <form id="fallback-user-form" class="user-form">
          <div class="form-grid">
            ${input("Họ tên", "name", user.name, "text", true)}
            ${input("Username", "username", user.username, "text", true)}
            ${input("Email", "email", user.email, "email", true)}
            ${input("Số điện thoại", "phone", user.phone, "tel")}
            ${input("Website", "website", user.website)}
            ${input("Đường", "street", user.address.street)}
            ${input("Số nhà/Căn hộ", "suite", user.address.suite)}
            ${input("Thành phố", "city", user.address.city)}
          </div>
          <div class="form-actions">
            <button class="primary-button" type="submit">${submitLabel}</button>
            <button type="button" data-action="close-dialog">Hủy</button>
          </div>
        </form>`;
    }

    function dialogMarkup() {
      if (!state.dialog) {
        return "";
      }

      const editing = state.dialog.kind === "edit";
      return `
        <div class="modal-overlay" role="presentation">
          <section class="modal-content" role="dialog" aria-modal="true" aria-labelledby="fallback-modal-title">
            <div class="modal-heading">
              <h2 id="fallback-modal-title">${editing ? "Chỉnh sửa người dùng" : "Thêm người dùng"}</h2>
              <button class="close-button" type="button" data-action="close-dialog">Đóng</button>
            </div>
            ${formMarkup(state.dialog.user, editing ? "Lưu thay đổi" : "Thêm người dùng")}
          </section>
        </div>`;
    }

    function rowsMarkup(users) {
      if (!users.length) {
        return '<p class="empty-state">Không có người dùng nào khớp với từ khóa.</p>';
      }

      const rows = users
        .map(
          (user) => `
            <tr>
              <td data-label="ID">${escapeHtml(user.id)}</td>
              <td data-label="Họ tên">${escapeHtml(user.name)}</td>
              <td data-label="Username">${escapeHtml(user.username)}</td>
              <td data-label="Email">${escapeHtml(user.email)}</td>
              <td data-label="Địa chỉ">${escapeHtml([user.address.street, user.address.suite, user.address.city].filter(Boolean).join(", ") || "Chưa cập nhật")}</td>
              <td data-label="Số điện thoại">${escapeHtml(user.phone || "Chưa cập nhật")}</td>
              <td class="actions" data-label="Thao tác">
                <button type="button" data-action="edit" data-id="${escapeHtml(user.id)}">Sửa</button>
                <button class="delete-button" type="button" data-action="delete" data-id="${escapeHtml(user.id)}">Xóa</button>
              </td>
            </tr>`,
        )
        .join("");

      return `
        <div class="table-scroll">
          <table>
            <thead>
              <tr><th>ID</th><th>Họ tên</th><th>Username</th><th>Email</th><th>Địa chỉ</th><th>Số điện thoại</th><th>Thao tác</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }

    function render(restoreSearchFocus = false, caretPosition = 0) {
      const filteredUsers = searchUsers();
      root.innerHTML = `
        <main class="app-shell" data-renderer="local-fallback">
          <header class="app-header">
            <p class="folio">Bài thực hành 01</p>
            <div class="header-grid">
              <h1>Quản lý người dùng</h1>
              <p>Thêm, tìm kiếm, chỉnh sửa và xóa dữ liệu người dùng bằng React.</p>
            </div>
          </header>
          <section class="control-panel" aria-label="Điều khiển danh sách">
            <div class="search-form">
              <label for="fallback-keyword">Tìm kiếm</label>
              <input id="fallback-keyword" type="search" value="${escapeHtml(state.keyword)}" placeholder="Tên, username, email hoặc thành phố" />
            </div>
            <div class="add-user"><button class="primary-button" type="button" data-action="add">Thêm người dùng</button></div>
          </section>
          ${state.notice ? `<p class="notice" role="status">${escapeHtml(state.notice)}</p>` : ""}
          <section class="results" aria-labelledby="fallback-results-title">
            <div class="results-header">
              <div><p class="folio">Danh sách</p><h2 id="fallback-results-title">Người dùng</h2></div>
              <div class="result-meta" aria-live="polite"><strong>${filteredUsers.length}</strong><span>/ ${state.users.length} người dùng đang hiển thị</span></div>
            </div>
            <p class="data-source">Nguồn dữ liệu: bộ dữ liệu mẫu cục bộ</p>
            ${rowsMarkup(filteredUsers)}
          </section>
        </main>
        ${dialogMarkup()}`;

      if (restoreSearchFocus) {
        const searchInput = document.getElementById("fallback-keyword");
        if (searchInput) {
          searchInput.focus();
          searchInput.setSelectionRange(caretPosition, caretPosition);
        }
      }
    }

    root.addEventListener("input", (event) => {
      if (event.target.id !== "fallback-keyword") {
        return;
      }

      state.keyword = event.target.value;
      render(true, event.target.selectionStart ?? state.keyword.length);
    });

    root.addEventListener("click", (event) => {
      if (event.target.classList.contains("modal-overlay")) {
        state.dialog = null;
        render();
        return;
      }

      const button = event.target.closest("button[data-action]");
      if (!button) {
        return;
      }

      const { action, id } = button.dataset;
      if (action === "add") {
        state.dialog = { kind: "add", user: emptyUser() };
      } else if (action === "edit") {
        const user = state.users.find((item) => item.id === id);
        if (user) {
          state.dialog = { kind: "edit", user: cloneUser(user) };
        }
      } else if (action === "delete") {
        const deletedUser = state.users.find((item) => item.id === id);
        state.users = state.users.filter((item) => item.id !== id);
        state.notice = deletedUser ? `Đã xóa ${deletedUser.name}.` : "";
      } else if (action === "close-dialog") {
        state.dialog = null;
      }
      render();
    });

    root.addEventListener("submit", (event) => {
      if (event.target.id !== "fallback-user-form") {
        return;
      }

      event.preventDefault();
      const form = event.target;
      if (!form.reportValidity()) {
        return;
      }

      const values = new FormData(form);
      const user = {
        name: values.get("name").trim(),
        username: values.get("username").trim(),
        email: values.get("email").trim(),
        phone: values.get("phone").trim(),
        website: values.get("website").trim(),
        address: {
          street: values.get("street").trim(),
          suite: values.get("suite").trim(),
          city: values.get("city").trim(),
        },
      };

      if (state.dialog.kind === "add") {
        const addedUser = { ...user, id: createId() };
        state.users.push(addedUser);
        state.notice = `Đã thêm ${addedUser.name} vào danh sách.`;
      } else {
        const savedUser = { ...user, id: state.dialog.user.id };
        state.users = state.users.map((item) => (item.id === savedUser.id ? savedUser : item));
        state.notice = `Đã lưu thay đổi cho ${savedUser.name}.`;
      }

      state.dialog = null;
      render();
    });

    render();
  }

  window.setTimeout(bootFallback, window.__reactAssetsFailed ? 0 : 1200);
})();
