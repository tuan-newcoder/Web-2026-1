# React CRUD Quản lý người dùng (Bài tập thực hành)

Ứng dụng React chạy trực tiếp bằng CDN (React 18 + Babel), không cần Node.js hay cài đặt npm. Cấu trúc bám sát 100% theo các bước hướng dẫn của tài liệu bài học.

## Cách chạy ứng dụng

1. Nhấp đúp mở tệp `index.html` trực tiếp bằng trình duyệt (Chrome, Edge, Firefox, Cốc Cốc,...).
2. Mã JSX được viết trực tiếp trong thẻ `<script type="text/babel">` ngay trong file `index.html`, đảm bảo chạy mượt mà kể cả khi mở qua giao thức tệp cục bộ (`file:///`).

## Cấu trúc Component & Luồng dữ liệu (State Lifting)

Ứng dụng gồm 4 Functional Component chuẩn theo yêu cầu:
1. **`App`**: Component gốc, quản lý toàn bộ state tập trung (`kw`, `newUser`) và truyền props xuống các con:
   - Truyền hàm cập nhật từ khóa `onChangeValue={setKeyword}` xuống `SearchForm`.
   - Truyền hàm nhận dữ liệu mới `onAdd={setNewUser}` xuống `AddUser`.
   - Truyền `keyword={kw}`, `user={newUser}`, `onAdded={() => setNewUser(null)}` xuống `ResultTable`.
2. **`SearchForm`**: Ô tìm kiếm nhận input từ người dùng, gọi `onChangeValue` để cập nhật từ khóa lên `App`.
3. **`AddUser`**: Nút thêm kèm Modal Form nhập liệu. Xử lý thuộc tính lồng `address` bằng Spread Operator `...` (Deep Copy) và gửi thông tin người dùng mới lên `App` qua callback `onAdd`.
4. **`ResultTable`**:
   - Sử dụng `useEffect` (với dependency array `[]`) gọi API `https://jsonplaceholder.typicode.com/users` đúng 1 lần khi mount.
   - Lắng nghe prop `user` qua `useEffect([user])` để tự động bổ sung người dùng mới vào bảng.
   - Lọc danh sách theo `name` hoặc `username`.
   - **Sửa (Edit)**: Sao chép sâu đối tượng `address` vào state `editing` và cập nhật bằng `Array.map()`.
   - **Xóa (Delete)**: Loại bỏ phần tử khỏi bảng bằng `Array.filter()`.

## Giao diện (CSS)

- Thiết kế giao diện hiện đại theo phong cách Slate & Indigo.
- Form modal dạng lưới 2 cột gọn gàng, có hiệu ứng làm mờ nền (Backdrop blur) thân thiện với người dùng.
