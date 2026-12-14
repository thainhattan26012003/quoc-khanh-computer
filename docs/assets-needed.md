# Ảnh cần chuẩn bị (khung giữ chỗ trên web)

Mỗi khung dưới đây hiện đang là ô trung tính có kích thước cố định (component `PhotoFrame`), nên khi có ảnh thật thì thay vào mà bố cục không xê dịch. Ảnh thật chụp tại cửa hàng; không dùng ảnh stock.

| Khung (nhãn trên web) | Ảnh cần | Tỷ lệ gợi ý | Xuất hiện ở |
|---|---|---|---|
| Ảnh quầy cửa hàng / bàn lắp ráp | Quầy bán hàng hoặc bàn lắp ráp PC, có người đang làm việc, ánh sáng tự nhiên | 4:3 (tối thiểu 1200×900) | Trang chủ, hero (chỉ hiện từ màn hình 900px trở lên) |
| Ảnh chủ cửa hàng | Ảnh chân dung chủ cửa hàng tại quầy, nhìn thẳng | 4:5 (tối thiểu 800×1000) | Trang chủ (Người bán và dịch vụ), Giới thiệu |
| Ảnh đội kỹ thuật viên | Ảnh nhóm kỹ thuật viên đang lắp hoặc kiểm tra máy | 4:5 (tối thiểu 800×1000) | Trang chủ (Người bán và dịch vụ), Giới thiệu |
| Ảnh mặt tiền cửa hàng | Ảnh mặt tiền nhìn từ ngoài đường, thấy rõ biển hiệu | 16:9 (tối thiểu 1280×720) trên trang chủ; 4:5 trên Giới thiệu | Trang chủ (Cửa hàng), Giới thiệu |
| Ảnh bài viết | Ảnh bìa cho mỗi bài ở Góc tư vấn (tải lên trường "cover" của bài, không cần sửa code) | 16:9 (tối thiểu 1280×720) | Trang chủ (Góc tư vấn), danh sách và trang bài `/tu-van` |
| Ảnh bìa bài viết | Như trên, hiện ở đầu trang bài viết khi bài chưa có ảnh bìa | 16:9 | `/tu-van/[slug]` |

Ảnh danh mục (tải lên trường "image" của danh mục trong trang quản trị): tỷ lệ 4:3, tối thiểu 800×600, hiện ở 6 ô danh mục trang chủ. Danh mục chưa có ảnh dùng ô trung tính.

Ảnh sản phẩm và ảnh PC dựng sẵn lấy từ trường ảnh của sản phẩm (tỷ lệ vuông cho thẻ sản phẩm, 4:3 hiển thị cho thẻ PC dựng sẵn).

## Nội dung cần cửa hàng điền

Bốn trang chính sách mẫu (`bao-hanh`, `doi-tra`, `giao-hang`, `bao-mat`) chứa các chỗ `[cần điền: …]` (thời hạn bảo hành, thời hạn đổi trả, phí giao hàng, thông tin liên hệ). Dùng chúng làm danh sách việc cần chuẩn bị, **đừng sửa trực tiếp trên trang mẫu**: `pnpm purge:sample` xóa luôn các trang mẫu. Làm theo [deploy.md](deploy.md) mục 8 bước 4: chạy purge trước, rồi tạo lại bốn trang trong `/admin` (mục Pages) với đúng các slug trên.
