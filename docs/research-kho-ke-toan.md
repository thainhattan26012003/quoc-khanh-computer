# Nghiên cứu cho đợt 2: kho, giá vốn, hóa đơn điện tử, công nợ

Ngày: 19/12/2026. Viết để lập kế hoạch đợt 2 (spec §4 "Kho đầy đủ"), có tính đến các câu trả lời của chủ:
- Kế toán ghi sổ bằng Excel, không dùng MISA.
- Công ty đang xuất hóa đơn điện tử cho mọi đơn bán, nhưng chưa rõ qua nhà cung cấp nào.
- Giá trên web đã gồm VAT. Hàng nhập có hóa đơn VAT.
- Giá vốn đầu kỳ lấy từ file Excel có giá nhập.
- Đợt này làm 3 phần: phiếu kho + giá vốn + lãi gộp, hóa đơn điện tử, nhà cung cấp + công nợ.
- Kế toán cần tải về 4 file: nhập–xuất–tồn, thẻ kho từng mã, công nợ, bảng kê hóa đơn.
- Serial để sau.

**Cách làm và ký hiệu**
- Văn bản pháp luật đọc từ bản PDF có chữ trên Công báo (congbao.chinhphu.vn). Bản PDF trên datafiles.chinhphu.vn của NĐ 174/2025 và TT 32/2025 là ảnh quét, không đọc được chữ.
- Phần B, C và E có hai trợ lý đọc tài liệu hãng và mã nguồn rồi báo lại. Người viết đã đối chiếu lại một phần: mục lục tài liệu Viettel, mã nguồn Payload trong `web/node_modules/payload` (bản 3.96.0).
- **(nguồn thứ cấp)**: blog, đại lý, trang tổng hợp.
- **(theo đoạn trích tìm kiếm)**: chỉ thấy qua kết quả tìm kiếm, chưa mở được trang.
- **(suy ra)**: kết luận của người viết, không có văn bản nói thẳng.
- Không ghi gì: đã đọc ở nguồn được dẫn.

---

## Tóm tắt

1. **Văn bản về hóa đơn đã đổi.** Từ 01/7/2026, NĐ 254/2026/NĐ-CP và TT 91/2026/TT-BTC thay NĐ 123/2020, NĐ 70/2025 và TT 32/2025. Thiết kế hóa đơn phải bám hai văn bản mới này, không bám NĐ 70.
2. **Chế độ kế toán: kế toán phải chọn.** TT 133/2016 vẫn dùng cho DN nhỏ và vừa. TT 99/2025 thay TT 200 từ 01/01/2026, và DN nhỏ và vừa được chọn áp dụng. TT 58/2026 dành cho DN siêu nhỏ từ 01/7/2026. Công ty 4 người nhiều khả năng là DN siêu nhỏ.
3. **Bình quân gia quyền sau mỗi lần nhập là hợp lệ**, cũng như đích danh và FIFO. Đã chọn thì phải dùng nhất quán giữa các kỳ. Riêng mẫu sổ hàng hóa của TT 58 ghi công thức bình quân cả kỳ.
4. **Phiếu nhập, phiếu xuất, biên bản kiểm kê chỉ là mẫu tham khảo.** Công ty được tự thiết kế, miễn đủ 7 nội dung ở Điều 16 Luật Kế toán. Sổ ghi bằng máy chỉ được sửa bằng chứng từ điều chỉnh (Điều 27.4). Vì vậy phiếu đã ghi sổ không được sửa hay xóa, chỉ được đảo.
5. **Mỗi lần bán đều phải lập hóa đơn**, vào lúc chuyển quyền sở hữu, kể cả khi khách không lấy. Khách không cho thông tin thì hóa đơn ghi "Bán cho người tiêu dùng". Không có cách gộp hóa đơn cuối ngày cho bán lẻ hàng hóa. DN đã dùng hóa đơn điện tử có mã thì không bắt buộc chuyển sang hóa đơn máy tính tiền.
6. **Thuế suất VAT của máy tính, linh kiện, màn hình, gear, thiết bị mạng là 8% đến hết 31/12/2026.** Các mặt hàng này không nằm trong danh mục loại trừ của NĐ 174/2025. Từ 01/01/2027, thuế suất về 10% nếu không có văn bản gia hạn, mà đến 19/12/2026 chưa thấy văn bản nào. Giá vốn hàng tồn không gồm VAT đầu vào được khấu trừ.
7. **API hóa đơn điện tử.** Chỉ Viettel S-Invoice có tài liệu REST đọc được, đủ các thao tác: lập, ký, thay thế, điều chỉnh, tra cứu, chống trùng giao dịch. meInvoice có API nhưng trang tài liệu chặn (lỗi 451). VNPT, BKAV và EasyInvoice không công bố tài liệu. Bên nào cũng yêu cầu công ty đã là khách hàng và đã đăng ký mẫu hóa đơn với cơ quan thuế.
8. **Mua phần mềm thay vì tự làm:** KiotViet Gói cao cấp 490.000đ/tháng là gói rẻ nhất có API và webhook tồn kho, nhưng gần bằng cả ngân sách vận hành. Sapo có API ở gói 600.000đ. MISA eShop không có API công khai. Nên tiếp tục tự làm module kho **(suy ra)**.
9. **Payload 3.96:**
   - Custom view khai báo qua `admin.components.views` và mặc định ai cũng mở được, nên phải tự kiểm tra người dùng.
   - Gọi qua Local API thì bỏ qua access control, nên khóa phiếu đã ghi sổ phải đặt trong hook `beforeChange`.
   - Ghi nhiều collection trong một transaction: truyền `req`, hoặc dùng `payload.db.beginTransaction`.
   - Gói Vercel Hobby chỉ cho cron chạy mỗi ngày 1 lần.
10. **Cách ERPNext và Odoo làm:**
    - Sổ kho chỉ ghi thêm, không sửa dòng cũ.
    - Giá bình quân chỉ tính lại khi nhập kho. Xuất kho lấy giá bình quân hiện tại.
    - Hủy phiếu bằng cách ghi bút toán đảo.
    - Phiếu lùi ngày: ERPNext tính lại các dòng sau đó, còn Odoo không cho lùi ngày.
    - Hàng khách trả: Odoo nhập lại theo giá vốn lúc bán, ERPNext theo giá bình quân hiện tại.

---

## A. Quy định pháp luật và kế toán ràng buộc thiết kế

### A1. Chế độ kế toán áp dụng năm 2026

**Thông tư 99/2025/TT-BTC** thay cho Thông tư 200/2014 ([Công báo](https://congbao.chinhphu.vn/van-ban/thong-tu-so-99-2025-tt-btc-46529.htm)).
- Ban hành 27/10/2025. Hiệu lực 01/01/2026, áp dụng cho năm tài chính bắt đầu từ ngày đó trở đi. Thay TT 200/2014, TT 75/2015, TT 53/2016 và TT 195/2012 (Điều 31 khoản 1).
- Áp dụng cho doanh nghiệp thuộc mọi lĩnh vực (Điều 2).
- **DN nhỏ và vừa "được lựa chọn áp dụng"**, nhưng phải dùng nhất quán ít nhất một năm kế toán. Khi đổi chế độ kế toán, phải trình bày lại số liệu so sánh và giải trình trong thuyết minh báo cáo tài chính (Điều 31 khoản 3).

**Thông tư 133/2016/TT-BTC** (chế độ kế toán DN nhỏ và vừa, gồm cả DN siêu nhỏ) ([Công báo](https://congbao.chinhphu.vn/van-ban/thong-tu-so-133-2016-tt-btc-21048.htm)).
- Áp dụng cho DN nhỏ và vừa, kể cả DN siêu nhỏ (Điều 2 khoản 1).
- DN được chọn chế độ TT 200 "và các văn bản sửa đổi, bổ sung hoặc thay thế", nay là TT 99. Khi chọn phải thông báo cho cơ quan thuế và dùng nhất quán trong năm tài chính (Điều 3 khoản 1).
- Trang Công báo không ghi văn bản nào thay thế TT 133.
- Có dự thảo thông tư thay TT 133 nhưng chưa ban hành. Một bài viết nói dự kiến áp dụng từ năm 2028 **(nguồn thứ cấp)** ([thuvienphapluat](https://thuvienphapluat.vn/hoi-dap-phap-luat/da-co-thong-tu-thay-the-thong-tu-1332016ttbtc-chua-138068381.html), [MISA AMIS](https://amis.misa.vn/293267/du-thao-thong-tu-thay-the-thong-tu-133/)).

**Thông tư 58/2026/TT-BTC** (chế độ kế toán DN siêu nhỏ) ([Công báo](https://congbao.chinhphu.vn/van-ban/thong-tu-so-58-2026-tt-btc-469663.htm)).
- Ban hành 25/5/2026, hiệu lực 01/7/2026, thay TT 132/2018 (Điều 12).
- Tiêu chí DN siêu nhỏ lấy theo pháp luật hỗ trợ DN nhỏ và vừa (Điều 2).
- DN siêu nhỏ được chọn chế độ DN nhỏ và vừa thay cho TT 58. Muốn đổi thì chỉ đổi từ đầu năm tài chính kế tiếp (Điều 4 khoản 3).
- DN siêu nhỏ nộp VAT theo phương pháp khấu trừ và TNDN theo thu nhập tính thuế dùng các sổ sau (Điều 8):
  - S2b-DNSN: sổ chi tiết doanh thu, chi phí;
  - S2c-DNSN: sổ chi tiết vật liệu, dụng cụ, sản phẩm, hàng hóa;
  - S2d-DNSN: sổ chi tiết tiền;
  - S3b-DNSN: sổ theo dõi nghĩa vụ thuế GTGT.
- Sổ chi tiết công nợ (S4a) là sổ tùy chọn (Điều 9).
- DN siêu nhỏ được tự thiết kế thêm biểu mẫu chứng từ và sổ, nếu tuân thủ Điều 16 và Điều 24 Luật Kế toán (Điều 4 khoản 5).

**Tiêu chí DN siêu nhỏ ngành thương mại, dịch vụ** (NĐ 80/2021/NĐ-CP Điều 5): có không quá 10 lao động tham gia BHXH bình quân năm, và doanh thu năm không quá 10 tỷ đồng hoặc tổng nguồn vốn không quá 3 tỷ đồng. Nguồn là trang hỏi đáp của Bộ Tài chính năm 2026, có dẫn nghị định này **(theo đoạn trích tìm kiếm)** ([MoF hỏi đáp](https://portal.mof.gov.vn/hoidapcstc/home/cthoidap/162337)).

### A2. Phương pháp tính giá xuất kho

**Thông tư 99/2025**, Phụ lục II, mục "Nguyên tắc kế toán hàng tồn kho", khoản 9 (Công báo số 1565+1566, trang 93–94; [Công báo](https://congbao.chinhphu.vn/van-ban/thong-tu-so-99-2025-tt-btc-46529.htm)):
- Có 5 phương pháp: (a) giá đích danh; (b) bình quân gia quyền; (c) FIFO; (d) giá bán lẻ (dành cho siêu thị và loại tương tự); (đ) chi phí chuẩn (dành cho sản xuất).
- Với bình quân gia quyền: "Giá trị trung bình có thể được tính theo từng kỳ hoặc sau từng lô hàng nhập về". Nghĩa là cả bình quân cuối kỳ lẫn bình quân sau mỗi lần nhập đều hợp lệ.
- Phương pháp đã chọn "phải được áp dụng nhất quán giữa các kỳ kế toán, trừ khi có sự thay đổi chính sách kế toán".
- Khoản 13 phân biệt hai cách theo dõi:
  - **kê khai thường xuyên** (tính giá xuất theo từng lần phát sinh). Văn bản nói cách này thường dùng cho "doanh nghiệp thương mại kinh doanh các mặt hàng có giá trị lớn như máy móc, thiết bị, hàng có kỹ thuật";
  - **kiểm kê định kỳ** (tính lượng xuất từ số tồn cuối kỳ).
- Không có LIFO.

**Thông tư 133/2016** Điều 22 khoản 8 cho phép 3 phương pháp: đích danh, bình quân gia quyền ("theo từng kỳ hoặc sau từng lô hàng nhập về") và FIFO ([Công báo](https://congbao.chinhphu.vn/van-ban/thong-tu-so-133-2016-tt-btc-21048.htm), Công báo số 1099+1100, trang 62–63).

**Thông tư 58/2026**, mẫu sổ S2c-DNSN (Điều 6 điểm 2.2 tiết c3, Công báo số 323, trang 89):
- Đơn giá xuất kho tính bằng công thức (Giá trị tồn đầu kỳ + Giá trị nhập trong kỳ) / (Số lượng tồn đầu kỳ + Số lượng nhập trong kỳ). Đây là **bình quân cả kỳ**.
- DN siêu nhỏ được sửa mẫu sổ (Điều 4 khoản 5). Vì vậy có dùng được bình quân sau mỗi lần nhập trên sổ này hay không là việc kế toán quyết **(suy ra)**.

**Đổi phương pháp hoặc đổi chế độ:**
- Đổi phương pháp tính giá là thay đổi chính sách kế toán, phải dùng nhất quán (TT 99 như trên).
- Đổi chế độ kế toán chỉ làm vào đầu năm tài chính, và phải thông báo cơ quan thuế (TT 133 Điều 3 khoản 1; TT 58 Điều 4 khoản 3).

**Giá gốc không gồm VAT đầu vào được khấu trừ:**
- TT 99, Phụ lục II, "Nguyên tắc kế toán hàng tồn kho" khoản 6: chỉ thuế không được hoàn lại mới tính vào giá trị hàng tồn kho, trong đó có "Thuế GTGT đầu vào của hàng tồn kho không được khấu trừ". Tài khoản 156 mục 1c: giá gốc hàng mua gồm giá mua, chi phí thu mua, thuế nhập khẩu… và "thuế GTGT hàng nhập khẩu (nếu không được khấu trừ)" (Công báo số 1565+1566 trang 92; số 1567+1568 trang 33).
- TT 133 Điều 22 khoản 6 quy định tương tự.
- Từ hai quy định trên: công ty khấu trừ VAT, nên giá vốn ghi theo giá chưa VAT **(suy ra trực tiếp)**.
- Chi phí thu mua (vận chuyển, bốc xếp…) tính vào giá gốc hàng hóa. Chi phí nhỏ liên quan nhiều mặt hàng thì được ghi thẳng vào giá vốn hàng bán (TT 99, Tài khoản 156 mục 1c).

**Điều kiện khấu trừ VAT đầu vào** **(theo đoạn trích tìm kiếm)** ([Báo Chính phủ](https://baochinhphu.vn/ke-khai-khau-tru-thue-gtgt-can-luu-y-gi-102251029100420236.htm)):
- Hàng mua từ 5 triệu đồng trở lên (giá đã gồm VAT) phải có chứng từ thanh toán không dùng tiền mặt mới được khấu trừ VAT (NĐ 181/2025/NĐ-CP Điều 26).
- Mua trả chậm: đến hạn trả theo hợp đồng mà chưa có chứng từ thanh toán thì phải kê khai giảm số thuế đã khấu trừ.
- Chưa đọc nguyên văn NĐ 181.

### A3. Phiếu nhập kho, phiếu xuất kho, biên bản kiểm kê

**Biểu mẫu chỉ để tham khảo:**
- TT 99 Điều 9: doanh nghiệp "tham khảo" mẫu ở Phụ lục I. Doanh nghiệp được thiết kế thêm hoặc sửa mẫu nếu tuân thủ Điều 16 Luật Kế toán. Khi tự thiết kế phải ban hành quy chế hạch toán nội bộ. Nếu không tự thiết kế thì dùng mẫu Phụ lục I.
- TT 133 Điều 84 khoản 2: biểu mẫu chứng từ "đều thuộc loại hướng dẫn".
- TT 58 Điều 4 khoản 5: tương tự.

**Nội dung bắt buộc của mọi chứng từ** (Luật Kế toán 88/2015/QH13 Điều 16 khoản 1; [Công báo](https://congbao.chinhphu.vn/thuoc-tinh-van-ban-so-88-2015-qh13-18393), số 1241+1242):
- a) tên và số hiệu chứng từ;
- b) ngày lập;
- c) tên, địa chỉ bên lập;
- d) tên, địa chỉ bên nhận;
- đ) nội dung nghiệp vụ;
- e) số lượng, đơn giá, số tiền ghi bằng số; riêng chứng từ thu, chi tiền thì tổng tiền ghi cả bằng số và bằng chữ;
- g) chữ ký, họ và tên của người lập, người duyệt và người liên quan.

Lưu ý: phần căn cứ của NĐ 174/2025 có nhắc một luật sửa đổi Luật Kế toán ngày 29/11/2024. Người viết chưa đọc luật này, nên chưa biết Điều 16, 17, 27 và 41 có bị sửa hay không.

**Chứng từ điện tử** (Điều 17): có đủ nội dung Điều 16, ở dạng dữ liệu điện tử, "được mã hóa mà không bị thay đổi" khi truyền, và phải được bảo mật, bảo toàn.

**Mẫu tham khảo trong TT 99** (Phụ lục I, Công báo số 1565+1566, trang 10–12):
- Phiếu nhập kho 01-VT ghi:
  - số phiếu, ngày lập, người giao hàng;
  - số hóa đơn hoặc lệnh nhập, kho nhập;
  - từng dòng hàng: tên, quy cách, mã, đơn vị tính, số lượng theo chứng từ, số lượng thực nhập, đơn giá, thành tiền;
  - tổng tiền, cả bằng chữ.
- Phiếu xuất kho 02-VT ghi người nhận, lý do xuất, kho xuất. Cột 2 là số lượng thực xuất, "chỉ có thể bằng hoặc ít hơn số lượng yêu cầu".
- Biên bản tổng hợp kiểm kê 05-VT ghi:
  - giờ, ngày kiểm kê; thành phần ban kiểm kê; mỗi kho một biên bản;
  - số lượng theo sổ và theo kiểm kê, phần thừa, phần thiếu, phẩm chất;
  - ý kiến xử lý chênh lệch.

**Sửa sổ kế toán ghi bằng máy** (Luật Kế toán Điều 27):
- Khoản 1: không được tẩy xóa làm mất dấu vết.
- Khoản 4: sổ ghi bằng phương tiện điện tử chỉ được sửa theo điểm c khoản 1, tức "lập 'chứng từ điều chỉnh' và ghi thêm số chênh lệch cho đúng".

**Yêu cầu với phần mềm kế toán** (TT 99 Điều 28 khoản 1):
- Khi sửa phải lưu lại dấu vết theo trình tự thời gian.
- Hệ thống phải có khả năng cảnh báo hoặc ngăn chặn việc cố ý sửa số liệu đã ghi sổ.
- Phải kết nối được, hoặc sẵn sàng kết nối, với phần mềm hóa đơn điện tử.

**Lưu trữ** (Luật Kế toán Điều 41 khoản 5): chứng từ dùng trực tiếp để ghi sổ, sổ kế toán và báo cáo tài chính năm lưu ít nhất 10 năm. Tài liệu chỉ phục vụ quản lý lưu ít nhất 5 năm.

### A4. Hóa đơn điện tử

**Văn bản đang hiệu lực:**
- **NĐ 254/2026/NĐ-CP** ([Công báo số 402](https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-254-2026-nd-cp-469957.htm), [vanban.chinhphu.vn](https://vanban.chinhphu.vn/?pageid=27160&docid=218689)): ban hành 30/6/2026, hiệu lực 01/7/2026, hướng dẫn Luật Quản lý thuế 108/2025/QH15. Nghị định này chấm dứt hiệu lực của NĐ 123/2020, Điều 1 NĐ 41/2022 và NĐ 70/2025 (Điều 43).
- **TT 91/2026/TT-BTC** ([Công báo số 464](https://congbao.chinhphu.vn/van-ban/thong-tu-so-91-2026-tt-btc-470171/67424.htm)): hiệu lực 01/7/2026, chấm dứt hiệu lực của TT 32/2025 (Điều 25).
- Như vậy câu hỏi gốc nhắc tới NĐ 70/2025 và TT 32/2025, nhưng hai văn bản này **đã hết hiệu lực từ 01/7/2026**. Phần dưới dẫn văn bản mới, và ghi kèm văn bản cũ khi cần so sánh.

**Ai dùng loại hóa đơn nào** (NĐ 254 Điều 6 khoản 1):
- a) Mặc định, tổ chức kinh tế dùng hóa đơn điện tử **có mã của cơ quan thuế**.
- b) Hóa đơn không có mã dành cho DN thuộc một số ngành như siêu thị, thương mại, thương mại điện tử…, và phải có hạ tầng đáp ứng điều kiện.
- c) Tổ chức có bán trực tiếp cho người tiêu dùng, kể cả "bán lẻ (trừ ô tô, mô tô, xe máy…)", thì dùng hóa đơn từ máy tính tiền.
- Nhưng: "Trường hợp tổ chức kinh tế… có hoạt động bán hàng hóa… trực tiếp đến người tiêu dùng đã đăng ký sử dụng hóa đơn điện tử theo quy định tại điểm a, điểm b khoản này thì **không bắt buộc** đăng ký sử dụng hóa đơn điện tử từ máy tính tiền".
- So với trước: NĐ 70/2025 (Điều 1 khoản 8, sửa Điều 11 NĐ 123) chỉ ghi DN bán lẻ "sử dụng" hóa đơn máy tính tiền, không có câu loại trừ này ([Công báo](https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-70-2025-nd-cp-44623.htm), số 613+614, trang 13–14). TT 32/2025 Điều 12 khoản 5 chỉ buộc đăng ký hóa đơn máy tính tiền với DN có hóa đơn đã đăng ký nhưng "chưa đảm bảo là hóa đơn điện tử có mã" ([Công báo](https://congbao.chinhphu.vn/van-ban/thong-tu-so-32-2025-tt-btc-45039/56688.htm)). Nay NĐ 254 nói rõ.

**Thời điểm lập hóa đơn** (NĐ 254 Điều 9 khoản 1): với bán hàng hóa, là "thời điểm chuyển giao quyền sở hữu hoặc quyền sử dụng hàng hóa cho người mua, không phân biệt đã thu được tiền hay chưa thu được tiền". Giao hàng nhiều lần thì mỗi lần giao đều phải lập hóa đơn (khoản 3).

**Không có lập gộp cuối ngày cho bán lẻ hàng hóa:**
- NĐ 123 Điều 9 khoản 4 điểm g từng cho chuỗi bán lẻ lập hóa đơn tổng hợp cuối ngày cho khách không lấy hóa đơn. Điều kiện là chuỗi hạch toán tập trung tại trụ sở chính và máy tính tiền chưa kết nối cơ quan thuế. NĐ 70 Điều 2 khoản 4 đã bãi bỏ điểm này.
- Trong NĐ 254, cách gộp cuối ngày hoặc gộp định kỳ chỉ còn cho một số trường hợp: thẻ trả trước viễn thông (Điều 9 khoản 4), khám chữa bệnh, hàng khuyến mại và biếu tặng (gộp theo tháng hoặc quý), và vài ngành dùng bảng kê. Không có trường hợp nào cho bán lẻ hàng hóa thông thường.
- Kết luận: mỗi đơn bán là một hóa đơn **(suy ra từ việc không có ngoại lệ)**.

**Khách không lấy hóa đơn hoặc không cho thông tin** (NĐ 254 Phụ lục "Nội dung của hóa đơn" điểm 4b):
- Người tiêu dùng có cung cấp tên, địa chỉ, số định danh thì phải ghi lên hóa đơn.
- Không cung cấp thì hóa đơn ghi rõ "Bán cho người tiêu dùng".
- Hóa đơn không có thông tin người mua hoặc xuất cho người tiêu dùng thì không được dùng để hạch toán chi phí hay quyết toán thuế.
- Vì vậy khách là doanh nghiệp phải đưa mã số thuế, tên, địa chỉ **(suy ra)**.

**Nội dung hóa đơn** (NĐ 254 Điều 10 khoản 1):
- Tên, ký hiệu, ký hiệu mẫu số; số hóa đơn; thông tin người bán và người mua.
- Hàng hóa: tên, đơn vị tính, số lượng, đơn giá; thành tiền chưa thuế; thuế suất; tiền thuế theo từng loại thuế suất; tổng tiền thanh toán.
- Chữ ký người bán. Chữ ký số người mua không bắt buộc.
- Thời điểm lập, thời điểm ký số, mã của cơ quan thuế.

**Hóa đơn từ máy tính tiền:**
- Không bắt buộc có chữ ký số. Thông tin người mua chỉ ghi "nếu người mua yêu cầu".
- Phải gửi cho người mua qua tin nhắn, email, đường dẫn hoặc mã QR.
- Nguồn: NĐ 70 Điều 1 khoản 8. NĐ 254 giữ loại hóa đơn này, và Điều 15 khoản 3 yêu cầu cuối ngày gửi dữ liệu cho cơ quan thuế.
- Nếu hóa đơn máy tính tiền lập sai thì chỉ được **thay thế**, không được điều chỉnh (TT 91 Điều 10 khoản 1 điểm c).

**Xử lý hóa đơn sai** (TT 91 Điều 10):
- Sai tên hoặc địa chỉ nhưng không sai mã số thuế, tiền hay thuế: báo người mua, gửi Mẫu 04/SS-HĐĐT, không phải lập lại hóa đơn (khoản 1 điểm a).
- Sai mã số thuế, hàng, tiền, thuế suất: chọn **điều chỉnh** (ghi "Điều chỉnh cho hóa đơn…") hoặc **thay thế** (ghi "Thay thế cho hóa đơn…") (khoản 1 điểm b).
- Người mua là cá nhân: người bán "thông báo cho người mua hoặc thông báo trên website của người bán". Người mua là tổ chức: hai bên lập văn bản thỏa thuận.
- Trong cùng tháng, nhiều hóa đơn sai giống nhau cho cùng một người mua thì được gộp vào một hóa đơn điều chỉnh, kèm bảng kê 01/BK-ĐCTT.

**Khách trả hàng** (TT 91 Điều 10 khoản 5 điểm c.1): người bán lập **hóa đơn điều chỉnh**, trừ khi hai bên thỏa thuận người mua lập hóa đơn trả hàng. Đổi hàng làm thay đổi giá trị cũng xử lý như vậy.

**Miễn phí dịch vụ hóa đơn** (NĐ 254 Điều 11): chỉ cho DN nhỏ và vừa tại địa bàn có điều kiện kinh tế – xã hội khó khăn, trong 12 tháng. DN khác trả phí theo hợp đồng với nhà cung cấp. Doanh nghiệp ở khu vực trung tâm Đà Nẵng có lẽ không thuộc diện này **(suy ra, chưa đối chiếu danh mục địa bàn)**.

### A5. Thuế suất VAT cho hàng máy tính năm 2026

**Mức giảm và thời hạn:**
- **NQ 204/2025/QH15** giảm 2 điểm phần trăm thuế suất VAT cho nhóm hàng chịu 10% theo khoản 3 Điều 9 Luật Thuế GTGT 48/2024/QH15. Hiệu lực từ 01/7/2025 đến hết 31/12/2026 ([toàn văn trên xaydungchinhsach.chinhphu.vn](https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-204-2025-qh15-ve-giam-thue-gia-tri-gia-tang-119250628082120511.htm)).
- **NĐ 174/2025/NĐ-CP** ([vanban.chinhphu.vn](https://vanban.chinhphu.vn/?pageid=27160&docid=214310), [Công báo số 895+896](https://congbao.chinhphu.vn/so-do-van-ban-so-174-2025-nd-cp-45374?cbid=57334)):
  - Điều 1 khoản 1 giảm thuế cho hàng đang chịu 10%, **trừ** hai nhóm:
    - a) viễn thông, tài chính, ngân hàng, chứng khoán, bảo hiểm, bất động sản, sản phẩm kim loại, sản phẩm khai khoáng trừ than (Phụ lục I);
    - b) hàng chịu thuế tiêu thụ đặc biệt trừ xăng (Phụ lục II).
  - DN khấu trừ áp dụng thuế suất 8% (khoản 2 điểm a).
  - Hóa đơn ghi "8%" ở dòng thuế suất (khoản 3 điểm a). Hóa đơn có nhiều thuế suất thì ghi rõ thuế suất từng mặt hàng (khoản 4).
  - Hiệu lực từ 01/7/2025 đến hết 31/12/2026 (Điều 2).

**Máy tính và linh kiện không bị loại trừ** (Công báo số 895+896, đọc qua bản PDF có chữ):
- Phụ lục I chỉ có các mục: B (sản phẩm khai khoáng, mã 06 và 07); C (công nghiệp chế biến) **chỉ có mã 24 "Sản phẩm kim loại"** (241 gang thép, 242 kim loại quý và kim loại màu, 243 đúc kim loại); J mã 61 dịch vụ viễn thông; K tài chính, ngân hàng; L bất động sản.
- Mã 26 (sản phẩm điện tử, máy vi tính và quang học) không có trong Phụ lục I. Phụ lục II (hàng chịu thuế tiêu thụ đặc biệt) không có hàng máy tính.
- Thiết bị mạng là hàng hóa, còn Phụ lục I chỉ loại trừ **dịch vụ** viễn thông (mã 61).
- Vì vậy máy tính, linh kiện, màn hình, gear và thiết bị mạng được hưởng **8%** đến hết 31/12/2026 **(suy ra từ việc đối chiếu danh mục; nên để kế toán xác nhận với từng mã hàng lạ)**.
- So với trước: NĐ 180/2024 (đợt giảm trước) có loại trừ hàng công nghệ thông tin ở Phụ lục III. Một bài viết nói NĐ 174 đã bỏ danh mục loại trừ đó **(nguồn thứ cấp)** ([luatvietnam](https://luatvietnam.vn/tin-van-ban-moi/dien-thoai-di-dong-may-tinh-bang-duoc-giam-thue-gtgt-tu-01-7-2025-186-102801-article.html)). Văn bản gốc NĐ 174 khớp với bài này: không có mục công nghệ thông tin.

**Từ 01/01/2027:**
- Đến 19/12/2026, người viết không tìm thấy văn bản gia hạn mức giảm VAT sang năm 2027 trên chinhphu.vn, baochinhphu.vn hay mof.gov.vn.
- NQ 43/2026/QH16 có áp dụng cho năm 2027 nhưng là giảm thuế TNCN và TNDN, không phải VAT ([xaydungchinhsach](https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-43-2026-qh16-ve-giam-thue-thu-nhap-ca-nhan-thue-thu-nhap-doanh-nghiep-119260830184758301.htm)).
- Nếu không có văn bản mới, thuế suất về **10%** từ 01/01/2027 **(suy ra)**. Cần theo dõi đến cuối tháng 12.

### Hệ quả cho thiết kế (A)

**Lưu dữ liệu và sửa phiếu:**
- **App không cần làm sổ cái hay tài khoản kế toán.** Kế toán ghi sổ bằng Excel. App lưu chứng từ gốc và xuất 4 file đã nói ở đầu tài liệu.
- Mẫu "Thẻ kho" và "Nhập–xuất–tồn" nên bám sổ S2c-DNSN (nếu công ty dùng TT 58) hoặc mẫu sổ chi tiết hàng hóa của TT 133. Cột gồm: chứng từ (số, ngày), diễn giải, đơn vị tính, đơn giá, rồi số lượng và thành tiền cho nhập, xuất, tồn.
- **Mỗi phiếu phải có đủ 7 nội dung của Điều 16:**
  - số phiếu theo dãy riêng từng loại;
  - ngày chứng từ;
  - bên lập (công ty) và bên nhận (nhà cung cấp hoặc khách);
  - lý do nhập hoặc xuất;
  - dòng hàng gồm số lượng, đơn giá, thành tiền;
  - người lập và người duyệt.
- In được ra PDF theo bố cục 01-VT, 02-VT, 05-VT, có chỗ ký, để kế toán lưu hồ sơ giấy nếu cần.
- **Phiếu có 2 trạng thái: Nháp → Đã ghi sổ.** Phiếu đã ghi sổ không sửa, không xóa. Muốn sửa thì lập phiếu đảo hoặc phiếu điều chỉnh (Luật Kế toán Điều 27.4; TT 99 Điều 28). Sổ `stock-movements` hiện tại vốn chỉ ghi thêm, nên hợp với cách này.
- Không xóa hẳn dữ liệu chứng từ trong 10 năm. Cần có kế hoạch sao lưu Supabase tương ứng.

**Giá vốn:**
- **Giá vốn tính trên giá chưa VAT.** Phiếu nhập lưu đơn giá chưa VAT, thuế suất VAT đầu vào và tiền VAT tách riêng. Chi phí vận chuyển khi mua hàng có thể phân bổ vào giá vốn hoặc ghi thẳng chi phí, tùy kế toán chọn.
- **Bình quân sau mỗi lần nhập hợp lệ**, nên giữ cách tính này để có lãi gộp theo thời gian thực. Nếu sổ thuế dùng bình quân cả kỳ (như mẫu S2c), thêm một báo cáo tính lại theo kỳ. Không trộn hai cách trong cùng một sổ.

**Công nợ nhà cung cấp:**
- Phiếu chi hoặc lần trả tiền phải ghi hình thức thanh toán (tiền mặt hay chuyển khoản).
- Hóa đơn mua từ 5 triệu đồng trả bằng tiền mặt thì cảnh báo, vì sẽ mất khấu trừ VAT.

**Hóa đơn bán ra:**
- **Lập hóa đơn khi giao hàng, không lập khi chốt đơn.** Với đơn giao tỉnh, thời điểm chuyển quyền sở hữu cần kế toán xác nhận (xem mục Còn mở).
- Mỗi đơn một hóa đơn. Đơn hủy sau khi đã có hóa đơn, hoặc khách trả hàng, phải sinh hóa đơn điều chỉnh có liên kết tới hóa đơn gốc.
- **Form đặt hàng (web và tạo đơn nhanh) nên có phần "Xuất hóa đơn công ty"** không bắt buộc, gồm mã số thuế, tên, địa chỉ, email nhận hóa đơn. Bỏ trống thì hóa đơn ghi "Bán cho người tiêu dùng".

**Thuế suất VAT trên dòng đơn:**
- Dòng đơn hàng phải lưu thuế suất tại thời điểm bán (8% hoặc 10%), không tính lại từ sản phẩm.
- Thuế suất mặc định lấy theo một bảng có ngày hiệu lực: 8% đến hết 31/12/2026, 10% từ 01/01/2027.
- Giá web đã gồm VAT, nên giá chưa thuế = giá gồm thuế / (1 + thuế suất). Phải thống nhất cách làm tròn với phần mềm hóa đơn.

---

## B. Tích hợp phần mềm kế toán và hóa đơn điện tử

### B1. MISA (ghi ngắn, vì kế toán không dùng MISA)

**MISA SME (bản 2026):**
- Có chức năng nhập khẩu từ Excel cho danh mục vật tư hàng hóa, chứng từ kho (nhập, xuất, chuyển kho) và bán hàng. Mẫu file tải trong phần mềm.
- Một chứng từ nhiều dòng thì lặp lại số chứng từ trên từng dòng.
- Chứng từ nhập vào ở trạng thái chưa ghi sổ. Chỉ được thêm mới; muốn sửa phải xóa rồi nhập lại.
- Nguồn: [helpsme.misa.vn](https://helpsme.misa.vn/2026/kb/html_10050000). Trang không liệt kê đủ cột; cột đầy đủ chỉ có trong file mẫu.

**MISA AMIS Kế toán:**
- Có tính năng "API kết nối" cho phép phần mềm khác đẩy chứng từ (tiền, mua hàng, bán hàng, kho) ([helpact.misa.vn](https://helpact.misa.vn/kb/lap-chung-tu-hach-toan-tu-du-lieu-ket-noi-voi-cac-ung-dung-khac-qua-api/)).
- Trang tài liệu cho lập trình viên [developer.misa.vn/products-openapi/AMISKT](https://developer.misa.vn/products-openapi/AMISKT) chỉ hiển thị khi chạy JavaScript, nên không đọc được. Vì vậy chưa rõ cách xác thực, điều khoản và chi phí.

**Hệ quả:** không cần làm. Nếu sau này kế toán chuyển sang MISA, file Excel xuất từ app chỉ cần đổi tên cột cho khớp file mẫu của MISA **(suy ra)**.

### B2. API hóa đơn điện tử: lập hóa đơn từ một đơn hàng

| Nhà cung cấp | Tài liệu API | Xác thực | Môi trường thử | Lập + ký + gửi | Thay thế, điều chỉnh | Hủy, tra cứu, tải PDF | Hóa đơn máy tính tiền |
|---|---|---|---|---|---|---|---|
| **Viettel S-Invoice** | Có: bản REST v2.0, cập nhật tới v2.45 ngày 04/06/2025, theo NĐ 70 (chưa theo NĐ 254). Tài liệu nằm trên Google Docs, không thuộc domain Viettel ([PDF](https://docs.google.com/document/d/1pnLbebmPQBmIuEo0iOhbXgrISllt_i2K/export?format=pdf)) | Mục 5.5: HTTPS + Basic Auth (tài khoản phải được bật quyền API trên web), hoặc `POST /auth/login` để lấy `access_token` | Mục 5.6: tài khoản test `0100109106-509`, mật khẩu xin đầu mối tích hợp. Host demo `demo-sinvoice.viettel.vn:8443` **(nguồn thứ cấp: module Odoo)** | Mục 7.2: phát hành, thay thế, điều chỉnh bằng chữ ký số HSM phía máy chủ. Mục 7.15–7.16: USB token, qua 2 bước lấy hash rồi ký. Mục 7.9: lập nháp. Mục 7.14: gửi email | Cùng API ở mục 7.2, 7.15, 7.16 | Mục 7.6 hủy; 7.7 tra cứu; 7.3–7.5 lấy file và PDF; 7.21 tra cứu theo `transactionUuid`. Mục 5.4 có cơ chế kiểm trùng giao dịch | Có. Changelog ghi cho phép dùng chữ ký USB và CloudCA để phát hành hóa đơn máy tính tiền qua API |
| **MISA meInvoice** | Có cổng doc.meinvoice.vn, nhưng trả lỗi HTTP 451 cả qua WebFetch lẫn curl. Trang giới thiệu nói API RESTful/JSON, có SDK, có hai kiểu tích hợp ([meinvoice.vn](https://www.meinvoice.vn/?p=10237)) | Bearer token. Đường dẫn ví dụ `/itg/invoicepublished/invoicestatus` **(theo đoạn trích tìm kiếm của trang InvoiceStatus)** | Không xác minh được | Không xác minh được | Không xác minh được | Có API trạng thái hóa đơn (theo đoạn trích) | Có sản phẩm hóa đơn máy tính tiền riêng và kết nối sẵn với KiotViet, Sapo, eShop (theo đoạn trích) |
| **VNPT Invoice** | Không tìm thấy tài liệu công khai. Một bài diễn đàn SAP năm 2018 nói VNPT cung cấp web service SOAP **(nguồn thứ cấp)** ([SAP answers](https://answers.sap.com/questions/581710/vnpt-e-invoice-integration-with-sap-vietnam-specif.html)) | ? | ? | ? | ? | ? | ? |
| **BKAV eHoaDon** | Không tìm thấy. bkav.com chỉ có hướng dẫn cho người dùng. Gọi được qua bên trung gian Tingee bằng tài khoản BKAV **(nguồn thứ cấp)** ([Tingee](https://developers.tingee.vn/docs/hoa-don-dien-tu/create-or-update-account)) | ? | ? | ? | ? | ? | ? |
| **EasyInvoice (SoftDreams)** | Không tìm thấy. Lưu ý einvoice.vn là của Thái Sơn, không phải EasyInvoice | ? | ? | ? | ? | ? | ? |
| **SePay eInvoice** (bên trung gian) | Có ([developer.sepay.vn](https://developer.sepay.vn/vi/einvoice-api/v1/xuat-hoa-don-dien-tu)) | Bearer token | Có chế độ test | `POST /v1/invoices/create` với `is_draft` | Có API hóa đơn điều chỉnh và thay thế, tham chiếu `original_invoice_reference_code` | Có danh sách, chi tiết, tải hóa đơn; không thấy API hủy. Mỗi hóa đơn chọn tài khoản nhà cung cấp qua `provider_account_id`; ví dụ trong tài liệu là "matbao". Không thấy danh sách đầy đủ các nhà cung cấp | ? |

**Có phải là khách hàng trước không:** có, với mọi bên.
- Viettel: doanh nghiệp phải khai báo mẫu hóa đơn trên web S-Invoice trước, và tài khoản phải được bật quyền API (tài liệu Viettel mục 3 và 5.5).
- SePay: trả lỗi 422 "Doanh nghiệp chưa đăng ký HĐĐT hoặc CQT chưa duyệt tờ khai" nếu chưa đăng ký.
- Theo quy định: phải đăng ký sử dụng hóa đơn điện tử với cơ quan thuế (Mẫu 01/ĐKTĐ-HĐĐT, TT 91 Điều 6) trước khi phát hành.
- Như vậy lập trình chỉ bắt đầu được sau khi biết nhà cung cấp và có tài khoản API. Riêng Viettel có tài khoản test dùng chung để làm thử trước.

**Giá:**
- meInvoice ([bảng giá](https://meinvoice.vn/bao-gia/), ghi hiệu lực từ 2020, có thể đã cũ):
  - hóa đơn thường 300 hóa đơn 450.000đ, 500 hóa đơn 650.000đ, 1.000 hóa đơn 1.050.000đ, phí khởi tạo 1.000.000đ;
  - hóa đơn máy tính tiền 300 hóa đơn 250.000đ, 1.000 hóa đơn 550.000đ;
  - hóa đơn chưa dùng hết được chuyển sang năm sau.
- Viettel qua đại lý: 300 hóa đơn 429.000đ, 1.000 hóa đơn 913.000đ **(nguồn thứ cấp)** ([accgroup](https://accgroup.vn/gia-hoa-don-dien-tu-viettel)).
- EasyInvoice qua đại lý: 300 hóa đơn 460.000đ cộng khởi tạo 500.000đ **(nguồn thứ cấp)**.
- BKAV, VNPT: không tìm thấy bảng giá.

**Lưu ý về "hủy":**
- TT 91 Điều 10 chỉ còn hai cách xử lý hóa đơn sai: điều chỉnh hoặc thay thế.
- API "hủy" của Viettel (mục 7.6) có trong tài liệu soạn theo NĐ 70. Chưa rõ API này còn đúng nghiệp vụ theo NĐ 254 hay không.

### Hệ quả cho thiết kế (B)

- **Việc đầu tiên là hỏi chủ: đang dùng nhà cung cấp nào, loại hóa đơn nào, ký số bằng gì.** Ký bằng USB token thì máy chủ không tự ký được, phải có người cắm token. Ký bằng HSM hoặc CloudCA thì máy chủ ký được.
- Làm một lớp adapter `InvoiceProvider` để có thể đổi nhà cung cấp mà không sửa phần còn lại. Các thao tác:
  - `issue(order)`: idempotent, dùng mã đơn làm khóa chống trùng, như `transactionUuid` của Viettel;
  - `replace(invoice, order)` và `adjust(invoice, delta)`;
  - `status(ref)` và `pdf(ref)`.
- Lưu trên đơn hàng các thông tin: ký hiệu mẫu số, ký hiệu hóa đơn, số hóa đơn, mã cơ quan thuế, mã tra cứu hoặc đường dẫn, và trạng thái (chờ cấp mã / đã cấp mã / lỗi).
- Mã cơ quan thuế có thể về chậm. Cần một job kiểm tra trạng thái và một danh sách "hóa đơn lỗi" trên dashboard **(suy ra)**.
- "Bảng kê hóa đơn" kế toán cần tải được dựng từ dữ liệu này: số, ngày, khách, mã số thuế, tiền chưa thuế, thuế suất, tiền thuế, tổng.
- Nếu nhà cung cấp hiện tại không có API, hoặc API cần đăng ký thêm, thì phương án tạm là xuất Excel theo mẫu nhập của nhà cung cấp để kế toán tải lên. Cách này chậm hơn và dễ trễ thời điểm lập hóa đơn **(suy ra)**.

---

## C. Mua phần mềm hay tự làm

| | KiotViet (bán lẻ) | Sapo POS | MISA eShop |
|---|---|---|---|
| Kho | Có serial/IMEI và kiểm kho bằng quét mã ([hướng dẫn](https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/huong-dan-hang-hoa/hang-hoa-serial-imei/)); giá vốn chỉ bình quân gia quyền ([bài năm 2019](https://www.kiotviet.vn/ki-ot-viet-hien-tai-dang-ho-tro-cach-tinh-gia-von-cho-san-pham-nhu-the-nao)); công nợ nhà cung cấp trên phiếu nhập | Có serial/IMEI, nhập hàng, trả hàng nhà cung cấp ([sapo.vn](https://www.sapo.vn/quan-ly-cua-hang-dien-thoai-dien-may.html)); giá vốn cố định hoặc bình quân (theo đoạn trích) | Có kết nối hóa đơn điện tử và phần mềm kế toán ở mọi gói; công nợ từ gói Professional |
| API ra website riêng | [Public API](https://www.kiotviet.vn/huong-dan-su-dung-public-api-retail/): OAuth2 `client_credentials`, token sống 24 giờ, header `Retailer`. GET tối đa 5.000 request/giờ. Có `/products`, `/productOnHands?lastModifiedFrom`. Webhook `stock.update`, `product.update`, `order.update`, ký HMAC-SHA256. Endpoint trả 4xx thì KiotViet **ngừng gửi** webhook | Private app (Basic Auth) và OAuth ([support.sapo.vn](https://support.sapo.vn/ung-dung-rieng-private-apps)); webhook **không có chủ đề tồn kho** ([webhook](https://support.sapo.vn/sapo-webhook)); tài liệu có vẻ viết cho Sapo Web | Không tìm thấy API công khai |
| Giá 1 cửa hàng, 2–3 người dùng | Gói hỗ trợ 270.000đ (3 tài khoản, **không có API**); Gói chuyên nghiệp 330.000đ (không có API); **Gói cao cấp 490.000đ: "Hỗ trợ kết nối API"**; có hóa đơn điện tử miễn phí theo hạn mức gói ([phí dịch vụ](https://www.kiotviet.vn/phi-dich-vu/)). Trang không ghi rõ tính theo tháng; softwares.com ghi "/mo" **(nguồn thứ cấp)** | Startup 170.000đ, Pro 249.000đ, Omni 449.000đ (không ghi có API); **Advanced 600.000đ: "Open API cơ bản"** ([bảng giá](https://www.sapo.vn/bang-gia-sapo-pos.html)) | s-Standard 199.000đ/tháng (2 người dùng); s-Professional 299.000đ ([báo giá PDF 21/04/2025](https://www.misaeshop.vn/wp-content/uploads/2025/06/ESHOP23-OL-BG-VI-1.0-Bao-gia-MISA-eShop_21042025.pdf)) |

**Đánh giá: có nên để một phần mềm bán hàng giữ số tồn, còn web Next.js chỉ bán hàng không** **(suy ra)**
- Chỉ KiotViet Gói cao cấp có đủ API và webhook để làm việc này.
- Cách làm sẽ là:
  - KiotViet giữ mã hàng, giá, tồn và giá vốn. Payload giữ nội dung sản phẩm (ảnh, thông số, SEO), ghép theo `code`.
  - Nhận webhook `stock.update`, đồng thời quét lại `/productOnHands` mỗi 5–15 phút, vì webhook có thể bị ngắt.
  - Đơn web phải đẩy sang KiotViet bằng `POST /orders` để giữ hàng.
- Nhược điểm:
  - 490.000đ/tháng gần bằng toàn bộ ngân sách vận hành.
  - Có hai nơi ghi đơn hàng. Tồn kho trên web trễ theo webhook, nên dễ bán quá số tồn.
  - Phải viết lại phần trừ kho, vốn đã chạy trong cùng transaction với đơn.
  - Đổi lại được máy POS tại quầy, quét mã, serial và hóa đơn điện tử tích hợp sẵn.
- Với một cửa hàng có 300–1100 mã hàng, đã có sổ kho chỉ ghi thêm và trừ kho trong transaction, **tự làm tiếp rẻ hơn và ít rủi ro đồng bộ hơn**.
- Nên xem lại KiotViet nếu bán tại quầy trở thành phần chính và cần máy POS.

### Hệ quả cho thiết kế (C)
- Giữ module kho tự làm. Có thể học một số điểm của KiotViet:
  - phiếu nhập có công nợ nhà cung cấp ngay trên phiếu;
  - kiểm kho liệt kê mã thiếu và mã thừa;
  - đơn trả hàng liên kết với đơn gốc.

---

## D. Payload CMS 3.x (bản 3.96.0 trong `web/node_modules/payload`)

### D1. Trang quản trị tùy biến
- **Trang mới ở cấp gốc:** `admin.components.views.<key> = { Component: '/path#Export', path: '/kho/nhap' }`.
- **Thay trang danh sách hoặc trang sửa của một collection:** `admin.components.views.list.Component` và `admin.components.views.edit.default.Component`. Còn `edit.root` thay toàn bộ phần tài liệu ([Custom Views](https://payloadcms.com/docs/custom-components/custom-views)).
- **Thêm tab vào trang sửa:** `admin.components.views.edit.<key> = { Component, path, tab: { label, href, order } }` ([Document Views](https://payloadcms.com/docs/custom-components/document-views)).
- View nhận các props `initPageResult` (có `req`, `payload`, `permissions`), `params`, `searchParams`. Muốn có khung trang quản trị thì bọc trong `DefaultTemplate` (từ `@payloadcms/next/templates`) và `Gutter`.
- **"All Custom Views are public by default"**: view tự viết thì ai cũng mở được, nên phải tự kiểm tra `initPageResult.req.user` (cùng trang tài liệu).
- Cách thứ hai: viết route Next.js riêng như các trang `/nhanh` hiện có. Cách này không có khung admin, nhưng dễ làm giao diện nhập phiếu nhanh trên điện thoại.

### D2. Phiếu có nhiều dòng, khóa lại sau khi ghi sổ
- **Access ở cấp collection:** `update` và `delete` có thể trả về một câu Where thay cho true/false ([Collection Access](https://payloadcms.com/docs/access-control/collections)). Khi đó phiếu không khớp điều kiện thì lệnh update bị từ chối. Mã nguồn đã kiểm tra: `collections/operations/updateByID.js` gộp Where của access với `id` rồi tìm phiếu. Không thấy phiếu mà access có Where thì ném lỗi `Forbidden`. Ví dụ dùng `update: () => ({ status: { equals: 'draft' } })`.
- **Access ở cấp field:** chỉ trả về true/false, không dùng được Where. Nếu trả `false` khi update thì **không báo lỗi**, field đó chỉ bị bỏ khỏi lệnh update ([Field Access](https://payloadcms.com/docs/access-control/fields)). Không nên dựa vào cách này để khóa dữ liệu.
- **Local API mặc định bỏ qua access** ("all Access Control is skipped by default", [Access Control overview](https://payloadcms.com/docs/access-control/overview)). Hook và script của app gọi với `overrideAccess: true`, như `orderStock.ts` hiện tại. Vì vậy **khóa thật phải đặt trong hook `beforeChange` và `beforeDelete`**: nếu `originalDoc.status === 'posted'` thì ném `ValidationError`. Access chỉ là lớp chặn thứ hai cho REST và trang admin.
- **Không dùng Versions/Drafts (`_status`) để làm trạng thái ghi sổ** **(suy ra)**. Drafts sinh ra để biên tập nội dung (nháp rồi xuất bản), và bản đã xuất bản vẫn sửa được. Dùng field `status` riêng (`draft` → `posted`, kèm `postedAt`, `postedBy`) rõ nghĩa hơn.
- Dòng hàng dùng field `array` (sản phẩm, số lượng, đơn giá, VAT), giống `orders.lines` hiện có.

### D3. Ghi nhiều collection trong một transaction
- Postgres bật transaction mặc định. Mỗi thao tác ghi tạo một transaction và gắn `req.transactionID`. Lệnh gọi lồng bên trong chỉ dùng chung transaction khi được truyền `req` ([Transactions](https://payloadcms.com/docs/database/transactions)). App đang làm đúng như vậy trong `orderAfterChange`.
- Trong endpoint hoặc script tự viết, tài liệu dùng:
  `const id = await payload.db.beginTransaction()` → các lệnh với `req: { transactionID: id }` → `payload.db.commitTransaction(id)`. Nếu lỗi thì `payload.db.rollbackTransaction(id)`.
- Payload cũng export `initTransaction(req)`, `commitTransaction(req)` và `killTransaction(req)` (`payload/dist/index.d.ts`). `initTransaction` trả `false` nếu `req` đã có transaction, tức hàm gọi không phải bên commit (`utilities/initTransaction.js`).
- Cảnh báo trong tài liệu: lệnh không `await` thì đừng truyền `transactionID` cho nó.
- **Ghi sổ một phiếu** nên là một thao tác Payload duy nhất (update phiếu sang `posted`). Các việc khác chạy trong `afterChange` với cùng `req`: tạo dòng `stock-movements`, cập nhật `stockQty` và giá vốn bình quân, ghi công nợ. Cách này giống đơn hàng hiện nay, nên không cần tự mở transaction.

### D4. Phân quyền khi cần
- Access là hàm nhận `req` và kiểm tra `req.user`, ví dụ field `role` trên `users`. Ví dụ trong tài liệu: chỉ `role === 'admin'` mới được xóa ([overview](https://payloadcms.com/docs/access-control/overview)).
- Spec hiện tại cho 3 tài khoản cùng quyền. Nếu sau này kỹ thuật viên chỉ được lập phiếu nháp, còn kế toán ghi sổ hoặc đảo phiếu, thì đặt kiểm tra role trong access `update` và trong hook ghi sổ **(suy ra)**.

### D5. Hàng đợi job và lịch chạy
- Task hoặc workflow có `schedule: [{ cron, queue }]`. Lịch chỉ **đưa job vào hàng đợi**, vẫn cần thứ gì đó để chạy job ([Schedules](https://payloadcms.com/docs/jobs-queue/schedules)).
- `autoRun` cần máy chủ chạy liên tục, "should not be used on serverless platforms like Vercel". Trên Vercel thì dùng Vercel Cron gọi `GET /api/payload-jobs/run`, và chặn truy cập bằng `jobs.access.run` cộng `CRON_SECRET` ([Queues](https://payloadcms.com/docs/jobs-queue/queues)).
- Mặc định endpoint chỉ cho người đã đăng nhập (`queues/endpoints/run.js`: `jobsConfig.access?.run ?? defaultAccess`).
- **Gói Vercel Hobby chỉ cho cron chạy 1 lần/ngày**, và có thể chạy lệch trong vòng 1 giờ. Gói Pro cho chạy mỗi phút ([Vercel Cron usage](https://vercel.com/docs/cron-jobs/usage-and-pricing)).
- Danh sách nợ quá hạn chỉ cần chạy hằng ngày, nên Hobby đủ. Còn kiểm tra trạng thái hóa đơn mỗi vài phút thì cần Pro, hoặc gọi lúc người dùng mở trang, hoặc dùng cron bên ngoài **(suy ra)**.

### Hệ quả cho thiết kế (D)
- Mỗi loại phiếu là một collection (hoặc một collection `stock-vouchers` có field `type`) với `status` nháp/đã ghi sổ và dòng hàng dạng `array`.
- Khóa phiếu đã ghi sổ bằng hook, dùng access có Where làm lớp chặn thêm.
- Việc ghi sổ đặt trong `afterChange` dùng chung `req`.
- Trang nhập phiếu nhanh trên điện thoại có thể làm theo kiểu `/nhanh`. Báo cáo nhập–xuất–tồn có thể là custom view trong admin, nhớ kiểm tra người dùng.

---

## E. Cách ERPNext và Odoo xử lý sổ kho và giá bình quân

Phiên bản đã đọc: ERPNext `version-16` và Odoo `19.0`, có đối chiếu thêm Odoo 18 và ERPNext 15. Ghi chú: Odoo 19 đã bỏ `stock_valuation_layer.py`.

Tiền tố link (ghép thêm đường dẫn và `#L` số dòng):
- **E** = https://github.com/frappe/erpnext/blob/d22758970c61af330a666f1e2720eb8ed78750c4/erpnext/
- **O19** = https://github.com/odoo/odoo/blob/cf007e941583afe66c07b11733ab2f18f2938746/addons/
- **O18** = https://github.com/odoo/odoo/blob/270ca7910a473bba2769a0ae1916f7eae42d4096/addons/
- **F** = https://github.com/frappe/frappe/blob/version-16/frappe/

**Tính lại giá bình quân khi nhập**
- ERPNext (`E stock/stock_ledger.py#L2443`, `get_moving_average_values`):
  - giá mới = (SL cũ·giá cũ + SL nhập·giá nhập) / SL mới;
  - nếu SL cũ ≤ 0 thì giá mới bằng giá nhập;
  - xuất kho không truyền `outgoing_rate` thì giá không đổi;
  - không cho tồn âm, trừ khi bật cấu hình (`validate_negative_stock` #L1934).
- Odoo 19 (`O19 stock_account/models/product.py#L698`, `_update_standard_price`): cùng công thức, tồn ≤ 0 thì giá lấy theo giá nhập. Tài liệu Odoo viết: "When products leave the warehouse, the average cost does not change" ([avg_price_valuation](https://www.odoo.com/documentation/19.0/applications/finance/accounting/get_started/avg_price_valuation.html)).

**Giá dùng cho từng loại phiếu**

| Phiếu | ERPNext (Moving Average, không serial) | Odoo AVCO |
|---|---|---|
| Xuất bán | Giá bình quân hiện tại; ghi lại giá xuất thực tế lên dòng (`update_outgoing_rate_on_transaction` #L2266) | Giá bình quân × SL (`O19 stock_account/models/stock_move.py#L307`) |
| Khách trả hàng | **Giá bình quân ngay trước lúc trả** (`get_moving_average_rate_for_return` #L2242). Chỉ khi giá đó bằng 0 mới dùng giá gốc. FIFO và hàng serial thì dùng giá của phiếu gốc | **Giá vốn lúc bán ra**, chia theo tỷ lệ số lượng (`_get_value_from_returns` #L546): "valued at the unit cost at which they left" ([operations_valuation](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/inventory_valuation/operations_valuation.html)) |
| Trả nhà cung cấp | Giá bình quân hiện tại (controller có gán giá nhập gốc nhưng nhánh Moving Average thay lại) (`E controllers/buying_controller.py#L1721`) | Xuất ra theo giá bình quân hiện tại; phần chênh với giá mua đưa sang kế toán (trang avg_price_valuation; người đọc thấy câu chữ chỗ này hơi mập mờ) |
| Xuất hủy | Giá bình quân hiện tại (#L1950) | Giá vốn hiện tại |
| Kiểm kê | Stock Reconciliation đặt **cả số lượng lẫn đơn giá**. Để trống đơn giá thì dùng giá hiện tại; giá trị chênh = giá trị mới − giá trị cũ (`stock_reconciliation.py#L1162`, `process_sle` #L1627) | Điều chỉnh theo "the product's current averaged cost" |
| Chi phí nhập thêm (landed cost) | Cộng vào giá phiếu nhập rồi tính lại các dòng sổ sau đó (`landed_cost_voucher.py#L507`) | Cộng vào giá trị của lần nhập; phần hàng đã bán thì ghi vào chi phí (O18) |

**Phiếu lùi ngày**
- ERPNext ([Repost Item Valuation](https://docs.frappe.io/erpnext/repost-item-valuation)):
  - nếu đã có dòng sổ sau ngày đó thì tạo một lệnh tính lại chạy nền (`E controllers/stock_controller.py#L3361`);
  - số lượng các dòng sau được cộng dồn ngay (`update_qty_in_future_sle` #L3183);
  - báo lỗi nếu làm một dòng sau bị âm (#L3437);
  - có thể giới hạn chỉ một số người được lùi ngày.
- Odoo: dịch chuyển hoàn tất luôn mang ngày giờ hiện tại (`O19 stock/models/stock_move.py#L2310`). `accounting_date` chỉ đổi ngày bút toán. Odoo không tính lại giá các lần xuất trước.

**Hủy phiếu**
- ERPNext:
  - Hủy thì đánh dấu `is_cancelled=1` cho các dòng sổ gốc, ghi thêm dòng đảo theo đúng giá gốc, rồi tính lại các dòng sau (`E stock/stock_ledger.py#L260`, `set_as_cancel` #L429).
  - Sổ cái chỉ "adds opposite rows" ([immutable ledger](https://docs.frappe.io/erpnext/immutable-ledger-in-erpnext)).
  - Phiếu đã ghi sổ không xóa được ("You must Cancel it first", `F model/delete_doc.py#L317`).
  - Muốn sửa thì hủy rồi "amend" thành bản `-1`, `-2` (`F model/document.py#L861`).
- Odoo: "You cannot cancel a stock move that has been set to 'Done'. Create a return…" (`O19 stock/models/stock_move.py#L2208`).

**Khóa phiếu sau khi ghi sổ (ERPNext)**
- `docstatus` có 3 giá trị: 0 nháp, 1 đã ghi sổ, 2 đã hủy.
- Sau khi ghi sổ, chỉ field có cờ `allow_on_submit` mới sửa được. Tài liệu khuyên chỉ bật cờ này cho ghi chú, không bật cho số lượng, giá hay ngày ([allow-on-submit](https://docs.frappe.io/framework/doctypes/allow-on-submit)).

**Các field chính của một dòng sổ kho** (`stock_ledger_entry.json`):
- `actual_qty`: số lượng thay đổi, có dấu;
- `qty_after_transaction`: số tồn sau dòng này;
- `incoming_rate` / `outgoing_rate`: đơn giá nhập / xuất;
- `valuation_rate`: giá bình quân sau dòng này;
- `stock_value`: giá trị tồn;
- `stock_value_difference`: giá trị thay đổi, là cơ sở tính giá vốn hàng bán;
- `posting_date`, `posting_time`: ngày giờ ghi sổ;
- `voucher_type`, `voucher_no`, `voucher_detail_no`: phiếu và dòng nguồn;
- `is_cancelled`: đã hủy.

**Serial (để sau)**
- ERPNext v16 gom serial theo từng phiếu trong "Serial and Batch Bundle" (có `voucher_type` và `voucher_no`). Serial No lưu phiếu tạo ra nó, `purchase_rate` và `warranty_expiry_date`. Ngày hết bảo hành tính bằng ngày giao + `warranty_period` của mặt hàng (`E stock/serial_batch_bundle.py#L617`).
- v16 không còn `delivery_document_no`: muốn biết serial đã xuất ở phiếu nào thì tra qua bundle.
- Odoo nối `stock.lot` với từng dòng dịch chuyển (`move_line.lot_id`). Odoo không có field bảo hành trong lõi.
- Cả hai mặc định tính giá theo mặt hàng, không theo từng serial.

### Hệ quả cho thiết kế (E)

**Cấu trúc sổ kho và giá vốn:**
- Thêm vào `stock-movements` các field:
  - `voucherType` / `voucherId` / `lineId`;
  - `unitCost`: đơn giá vốn dùng cho dòng này;
  - `valueChange`: giá trị thay đổi;
  - `qtyAfter`, `avgCostAfter`, `valueAfter`.
- Thêm vào `products` hai field `avgCost` và `stockValue`, cập nhật cùng câu `UPDATE` nguyên tử với `stockQty`.
- **Nhập:** tính lại giá bình quân theo công thức trên. Nếu tồn ≤ 0 thì lấy giá nhập.
- **Xuất bán, xuất hủy:** lấy `avgCost` hiện tại và chụp giá này lên dòng đơn hoặc dòng phiếu (`costAtSale`). Lãi gộp theo ngày, sản phẩm, danh mục tính từ giá đã chụp này, không tính lại.
- **Khách trả hàng:** khuyến nghị theo Odoo, nhập lại theo `costAtSale` của dòng đơn gốc, để lãi gộp được đảo đúng **(suy ra; cần kế toán chọn)**.
- **Trả nhà cung cấp:** có hai lựa chọn, kế toán quyết:
  - xuất theo giá bình quân hiện tại, như ERPNext và Odoo;
  - xuất theo giá mua gốc rồi tính lại giá bình quân.
- **Kiểm kê:** phiếu kiểm kê ghi số đếm thực tế. Chênh lệch sinh dòng thừa hoặc thiếu theo giá bình quân hiện tại.

**Hủy, lùi ngày, tồn âm:**
- **Hủy, đảo phiếu:** đánh dấu dòng sổ gốc và ghi dòng đảo đúng giá gốc, không xóa. Cách này khớp Luật Kế toán Điều 27.4.
- **Lùi ngày:** với quy mô nhỏ, đơn giản nhất là làm như Odoo:
  - thứ tự tính giá vốn theo thời điểm ghi sổ thực tế;
  - "ngày chứng từ" chỉ để hiển thị và lập báo cáo theo kỳ;
  - khóa kỳ đã chốt.
- Nếu kế toán bắt buộc tính giá theo ngày chứng từ, phải tính lại toàn bộ dòng sau của mặt hàng đó trong cùng transaction, như ERPNext. Với 1.100 mã hàng thì làm được, nhưng các báo cáo lãi gộp đã xuất trước đó sẽ đổi số.
- **Tồn âm:** giữ việc chặn như hiện tại, giống mặc định của ERPNext.

**Dữ liệu đầu kỳ:**
- Tạo một "phiếu nhập số dư đầu kỳ" từ file Excel, gồm mã hàng, số lượng và giá nhập (giá chưa VAT).

---

## Còn mở: cần hỏi chủ / kế toán

1. **Chế độ kế toán:** công ty đang theo TT 133, TT 58 (DN siêu nhỏ, từ 01/7/2026) hay TT 99? Công ty có đủ tiêu chí DN siêu nhỏ không (≤ 10 lao động có BHXH, và doanh thu ≤ 10 tỷ hoặc nguồn vốn ≤ 3 tỷ)?
2. **Phương pháp tính giá xuất kho trên sổ thuế:** bình quân cả tháng hay bình quân sau mỗi lần nhập? App sẽ tính bình quân sau mỗi lần nhập. Nếu sổ dùng bình quân tháng thì cần thêm báo cáo riêng.
3. **Hóa đơn điện tử:**
   - Nhà cung cấp hiện tại là ai?
   - Loại hóa đơn: có mã, không mã, hay máy tính tiền?
   - Ký số bằng USB token hay HSM/CloudCA?
   - Gói API có sẵn hay phải mua thêm? Nếu nhà cung cấp không có API thì có đổi sang bên có API (ví dụ Viettel) không?
4. **Thời điểm xuất hóa đơn cho đơn giao tỉnh, thu tiền khi giao:** lúc giao cho đơn vị vận chuyển hay lúc khách nhận hàng? Đơn tại quầy thì xuất ngay khi bán.
5. **Hàng khách trả:** nhập lại theo giá vốn lúc bán hay giá bình quân hiện tại? **Trả nhà cung cấp:** theo giá mua gốc hay giá bình quân hiện tại?
6. **Chi phí vận chuyển khi mua hàng:** phân bổ vào giá vốn từng mặt hàng hay ghi thẳng chi phí?
7. **Giá web từ 01/01/2027, khi VAT về 10%:** giữ giá gồm thuế (lãi gộp giảm khoảng 1,85% doanh thu) hay tăng giá? Ai theo dõi văn bản gia hạn, nếu có?
8. **Khách doanh nghiệp:** thêm phần "Xuất hóa đơn công ty" (mã số thuế, tên, địa chỉ, email) vào form đặt hàng web và tạo đơn nhanh?
9. **Khóa kỳ:** khóa sổ theo tháng không? Ai được mở lại kỳ đã khóa? Có cho phiếu lùi ngày vào kỳ chưa khóa không?
10. **Phân quyền:** kỹ thuật viên chỉ lập phiếu nháp, còn kế toán ghi sổ và đảo phiếu? Hay giữ 3 tài khoản cùng quyền như spec?
11. **Kiểm kê:** bao lâu một lần? Chênh lệch xử lý thế nào (biên bản, người chịu trách nhiệm)?
12. **Công nợ:** hạn thanh toán mặc định cho nhà cung cấp và cho khách? Có quy định trả nhà cung cấp từ 5 triệu bằng chuyển khoản không?
13. **Vercel:** đang dùng gói Hobby hay Pro? Điều này quyết định có chạy được job kiểm tra hóa đơn mỗi vài phút hay không.
14. **Phần mềm bán hàng có sẵn:** chủ có muốn máy POS tại quầy không? Nếu có, KiotViet Gói cao cấp (490.000đ/tháng) mới đáng cân nhắc.

---

## Nguồn không truy cập được, hoặc chỉ thấy qua đoạn trích tìm kiếm

**Không truy cập được:**
- https://doc.meinvoice.vn/ và /about: HTTP 451, cả qua WebFetch lẫn curl.
- https://developer.misa.vn/products-openapi/AMISKT: chỉ trả về tiêu đề, vì trang render bằng JavaScript.
- https://sinvoice.viettel.vn/bang-gia: chuyển hướng tới sme.viettel.vn, chỉ trả về tiêu đề.
- vbpl.vn, trang toàn văn Luật Kế toán: chỉ hiện "Đang tải dữ liệu". Đã dùng bản trên Công báo thay thế.
- datafiles.chinhphu.vn, PDF của NĐ 174/2025 và TT 32/2025: là ảnh quét, không có chữ. Đã dùng bản trên Công báo.
- https://docs.frappe.io/framework/user/en/basics/doctypes/docstatus: 404. Đã đọc mã nguồn Frappe thay thế.
- https://www.kiotviet.vn/bang-gia-phan-mem-quan-ly-ban-hang/: 404 (URL đoán). Đã dùng /phi-dich-vu/.
- Tài liệu API của VNPT Invoice, BKAV eHoaDon, EasyInvoice: không tìm thấy bản công khai.

**Chỉ thấy qua đoạn trích tìm kiếm:**
- Hỏi đáp Bộ Tài chính về tiêu chí NĐ 80/2021.
- Báo Chính phủ về NĐ 181/2025 Điều 26.
- Trang InvoiceStatus của meInvoice.
- Release note API của AMIS (R20, R21).
- Giá vốn của Sapo.
