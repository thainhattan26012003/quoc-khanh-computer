// Sample advice posts and policy pages for `pnpm seed:sample`. Everything here is isSample: purge removes it and
// check:launch blocks launch while it exists. Policy facts the shop must supply are marked `[cần điền: …]`.

type Block = { t: 'h2' | 'p'; text: string } | { t: 'ul'; items: string[] }

const text = (s: string) => ({ type: 'text', version: 1, text: s, format: 0, detail: 0, mode: 'normal', style: '' })
const base = { version: 1, format: '', indent: 0, direction: 'ltr' as const }

export function lexical(blocks: Block[]) {
  const children = blocks.map((b) => {
    if (b.t === 'h2') return { ...base, type: 'heading', tag: 'h2', children: [text(b.text)] }
    if (b.t === 'ul') {
      return {
        ...base,
        type: 'list',
        listType: 'bullet',
        tag: 'ul',
        start: 1,
        children: b.items.map((it, i) => ({ ...base, type: 'listitem', value: i + 1, children: [text(it)] })),
      }
    }
    return { ...base, type: 'paragraph', textFormat: 0, textStyle: '', children: [text(b.text)] }
  })
  return { root: { ...base, type: 'root', children } }
}

export type SamplePost = { title: string; slug: string; excerpt: string; blocks: Block[] }
export type SamplePage = { title: string; slug: string; blocks: Block[] }

export const SAMPLE_POSTS: SamplePost[] = [
  {
    title: 'Chọn laptop sinh viên dưới 15 triệu',
    slug: 'chon-laptop-sinh-vien-duoi-15-trieu',
    excerpt: 'Ngân sách 15 triệu nên ưu tiên gì: RAM, ổ cứng SSD, pin hay màn hình. Vài nguyên tắc để khỏi mua nhầm.',
    blocks: [
      { t: 'p', text: 'Với sinh viên, laptop dùng gần như mỗi ngày: soạn báo cáo, họp nhóm online, xem tài liệu, thỉnh thoảng chỉnh ảnh hoặc chạy phần mềm của ngành. Trong tầm 15 triệu, bạn không cần cấu hình mạnh nhất, bạn cần chiếc máy không làm mình bực mỗi lần mở lên.' },
      { t: 'h2', text: 'Ưu tiên theo thứ tự' },
      { t: 'ul', items: ['RAM từ 8GB trở lên. Mở trình duyệt nhiều tab cùng phần mềm họp online là đã tốn khá nhiều RAM. Nếu máy cho nâng cấp, hỏi trước xem còn khe RAM trống không.', 'Ổ cứng SSD, tối thiểu 256GB, tốt hơn là 512GB. SSD quyết định tốc độ khởi động và mở ứng dụng nhiều hơn bộ xử lý.', 'Pin và trọng lượng. Nếu mang máy đến giảng đường mỗi ngày, một chiếc nhẹ, pin dùng được cả buổi quan trọng hơn card đồ họa rời.', 'Màn hình. Chọn tấm nền IPS, độ phân giải Full HD. Ngồi nhìn vài tiếng mỗi ngày, màn hình tệ mệt hơn bạn nghĩ.'] },
      { t: 'h2', text: 'Khi nào cần card đồ họa rời' },
      { t: 'p', text: 'Chỉ cần khi ngành học của bạn dùng đồ họa 3D, dựng phim hoặc chạy mô phỏng nặng. Học kinh tế, ngôn ngữ, công nghệ thông tin ở mức lập trình web thì card đồ họa tích hợp là đủ. Tiền tiết kiệm được nên dồn vào RAM và SSD.' },
      { t: 'h2', text: 'Máy mới hay máy cũ' },
      { t: 'p', text: 'Máy cũ cùng tầm giá thường có cấu hình cao hơn, nhưng cần kiểm tra kỹ pin, bản lề, bàn phím và tình trạng bảo hành. Máy mới yên tâm hơn về nguồn gốc và chế độ bảo hành. Dù chọn loại nào, hãy yêu cầu xem máy chạy thật và hỏi rõ thời hạn bảo hành bằng văn bản.' },
      { t: 'h2', text: 'Trước khi chốt' },
      { t: 'p', text: 'Ghi ra những phần mềm bạn chắc chắn sẽ dùng trong năm học tới, rồi đối chiếu với yêu cầu cấu hình của từng phần mềm. Nếu chưa chắc, hãy ghi lại ngành học và ngân sách rồi so sánh vài mẫu cùng tầm giá. Đừng chạy theo thông số cao nhất, hãy chọn chiếc máy vừa đủ dùng và còn chỗ để nâng cấp.' },
    ],
  },
  {
    title: 'Build PC gaming 20 triệu chơi được gì',
    slug: 'build-pc-gaming-20-trieu-choi-duoc-gi',
    excerpt: 'Tầm 20 triệu cho bộ PC gaming: chia tiền thế nào giữa CPU, card đồ họa, RAM và nguồn, và kỳ vọng hợp lý ở độ phân giải Full HD.',
    blocks: [
      { t: 'p', text: 'Ngân sách 20 triệu cho bộ máy để bàn là mức mà nhiều bạn bắt đầu hỏi build gaming. Ở mức này, mục tiêu hợp lý là chơi mượt phần lớn game phổ biến ở độ phân giải Full HD (1920x1080), chưa phải mọi game mới nhất ở cài đặt tối đa.' },
      { t: 'h2', text: 'Chia tiền thế nào' },
      { t: 'p', text: 'Card đồ họa quyết định số khung hình khi chơi, nên đây là khoản nên chi nhiều nhất, thường chiếm khoảng 35 đến 40 phần trăm ngân sách. CPU vừa đủ để không làm nghẽn card đồ họa. Phần còn lại chia cho bo mạch chủ, RAM, ổ SSD, nguồn và vỏ case.' },
      { t: 'ul', items: ['CPU tầm trung 6 nhân trở lên, đủ cho game và vài tác vụ chạy nền như Discord, trình duyệt.', 'RAM 16GB chạy hai thanh, để bộ nhớ chạy chế độ kênh đôi.', 'SSD 500GB trở lên. Game hiện nay nặng, 256GB đầy rất nhanh.', 'Nguồn của hãng có tên tuổi, công suất dư một chút so với nhu cầu. Đây là chỗ không nên tiết kiệm vì nguồn kém ảnh hưởng đến cả bộ máy.'] },
      { t: 'h2', text: 'Kỳ vọng hợp lý' },
      { t: 'p', text: 'Các game thi đấu phổ biến thường chạy rất cao khung hình ở Full HD. Các game đồ họa nặng nên chỉnh cài đặt ở mức trung bình đến cao để giữ khung hình ổn định. Con số cụ thể phụ thuộc vào từng game và từng bản cập nhật, nên hãy xem video thử nghiệm đúng cấu hình bạn định mua trước khi quyết định.' },
      { t: 'h2', text: 'Đừng quên' },
      { t: 'p', text: 'Màn hình, bàn phím, chuột và tai nghe cũng nằm ngoài 20 triệu nếu bạn chưa có. Nếu chưa có màn hình, hãy tính riêng một khoản cho nó. Một màn hình tần số quét 144Hz sẽ tận dụng tốt card đồ họa hơn so với màn hình 60Hz. Khi đã có ngân sách và nhu cầu, hãy lập cấu hình cụ thể rồi so giá giữa các nơi bán.' },
    ],
  },
  {
    title: 'Chuột không dây hay có dây cho dân văn phòng',
    slug: 'chuot-khong-day-hay-co-day-cho-dan-van-phong',
    excerpt: 'Chuột không dây tiện, chuột có dây bền và không lo hết pin. Cách chọn theo thói quen làm việc của bạn.',
    blocks: [
      { t: 'p', text: 'Chuột là món bạn chạm vào hàng nghìn lần mỗi ngày, nhưng thường được chọn vội. Với công việc văn phòng, câu hỏi đầu tiên không phải là hãng nào mà là có dây hay không dây.' },
      { t: 'h2', text: 'Chuột không dây' },
      { t: 'ul', items: ['Bàn làm việc gọn, không vướng dây, dễ mang theo khi đi họp hoặc làm ở quán cà phê.', 'Có hai kiểu kết nối: đầu thu USB riêng và Bluetooth. Bluetooth không chiếm cổng USB nhưng đôi khi trễ nhẹ khi máy vừa thức dậy.', 'Dùng pin AA hoặc pin sạc. Hãy xem thời lượng pin tính theo tháng chứ không theo giờ, và nhớ có sẵn pin dự phòng nếu dùng pin rời.'] },
      { t: 'h2', text: 'Chuột có dây' },
      { t: 'ul', items: ['Không cần lo pin, cắm vào là dùng, phản hồi ổn định.', 'Giá thường thấp hơn cùng chất lượng cảm biến.', 'Phù hợp máy bàn cố định ở văn phòng, nơi dây không phải di chuyển nhiều.'] },
      { t: 'h2', text: 'Những điểm nên kiểm tra' },
      { t: 'p', text: 'Kích thước vừa bàn tay quan trọng hơn thông số DPI. Cầm thử nếu có thể: tay lớn cần chuột dài hơn, tay nhỏ dễ mỏi với chuột quá to. Nếu làm bảng tính cả ngày, hãy chú ý bánh xe cuộn êm và nút bấm không quá cứng. Một số mẫu có bánh xe cuộn nhanh hoặc nút bên hỗ trợ thao tác tiến lùi trình duyệt, khá tiện khi xử lý nhiều tài liệu.' },
      { t: 'h2', text: 'Gợi ý chọn nhanh' },
      { t: 'p', text: 'Làm việc cố định một chỗ: chuột có dây là lựa chọn bền và đỡ phiền. Hay di chuyển giữa các phòng họp hoặc dùng laptop: chuột không dây. Nếu còn phân vân, hãy mượn cầm thử vài mẫu theo loại máy và thói quen làm việc của bạn.' },
    ],
  },
]

const todo = (s: string) => `[cần điền: ${s}]`

export const SAMPLE_PAGES: SamplePage[] = [
  {
    title: 'Chính sách bảo hành',
    slug: 'bao-hanh',
    blocks: [
      { t: 'p', text: 'Trang này là mẫu cấu trúc. Cửa hàng cần điền các thông tin trong ngoặc vuông trước khi mở bán.' },
      { t: 'h2', text: '1. Thời hạn bảo hành' },
      { t: 'ul', items: [`Laptop, PC dựng sẵn: ${todo('số tháng bảo hành')}.`, `Linh kiện (CPU, mainboard, RAM, VGA, ổ cứng, nguồn): ${todo('số tháng bảo hành theo từng nhóm')}.`, `Gear và phụ kiện: ${todo('số tháng bảo hành')}.`] },
      { t: 'h2', text: '2. Điều kiện được bảo hành' },
      { t: 'p', text: `${todo('điều kiện được bảo hành, ví dụ còn thời hạn, còn tem hoặc số seri, lỗi do nhà sản xuất')}. ${todo('các trường hợp từ chối bảo hành')}.` },
      { t: 'h2', text: '3. Cách gửi bảo hành' },
      { t: 'p', text: `Mang sản phẩm đến cửa hàng tại ${todo('địa chỉ tiếp nhận bảo hành')} hoặc liên hệ ${todo('số điện thoại, Zalo')}. Thời gian xử lý dự kiến: ${todo('số ngày làm việc')}.` },
      { t: 'h2', text: '4. Liên hệ' },
      { t: 'p', text: `Giờ tiếp nhận: ${todo('giờ làm việc')}. Hotline: ${todo('số hotline')}.` },
    ],
  },
  {
    title: 'Chính sách đổi trả',
    slug: 'doi-tra',
    blocks: [
      { t: 'p', text: 'Trang này là mẫu cấu trúc. Cửa hàng cần điền các thông tin trong ngoặc vuông trước khi mở bán.' },
      { t: 'h2', text: '1. Thời hạn đổi trả' },
      { t: 'p', text: `${todo('thời hạn và trường hợp được đổi hoặc trả, tính từ ngày nhận hàng')}.` },
      { t: 'h2', text: '2. Điều kiện' },
      { t: 'ul', items: [`${todo('giấy tờ cần mang theo, ví dụ hóa đơn hoặc mã đơn hàng')}.`, `${todo('yêu cầu về hộp, phụ kiện, quà tặng kèm')}.`, `${todo('điều kiện về tình trạng ngoại hình sản phẩm')}.`] },
      { t: 'h2', text: '3. Hoàn tiền' },
      { t: 'p', text: `Hình thức hoàn tiền: ${todo('tiền mặt hoặc chuyển khoản')}. Thời gian hoàn tiền: ${todo('số ngày làm việc')}. Phí đổi trả nếu có: ${todo('mức phí hoặc ghi không có')}.` },
      { t: 'h2', text: '4. Liên hệ' },
      { t: 'p', text: `Liên hệ ${todo('số điện thoại, Zalo')} để được hướng dẫn đổi trả.` },
    ],
  },
  {
    title: 'Chính sách giao hàng',
    slug: 'giao-hang',
    blocks: [
      { t: 'p', text: 'Trang này là mẫu cấu trúc. Cửa hàng cần điền các thông tin trong ngoặc vuông trước khi mở bán.' },
      { t: 'h2', text: '1. Khu vực giao hàng' },
      { t: 'p', text: `Giao và lắp đặt tận nơi trong nội thành Đà Nẵng. Các quận, huyện được giao: ${todo('danh sách khu vực')}. Ngoài khu vực này: ${todo('hình thức giao hoặc ghi không giao')}.` },
      { t: 'h2', text: '2. Phí giao hàng' },
      { t: 'ul', items: [`Nội thành: ${todo('mức phí hoặc điều kiện miễn phí')}.`, `Ngoài nội thành: ${todo('mức phí')}.`, `Lắp đặt tận nơi: ${todo('mức phí hoặc ghi miễn phí')}.`] },
      { t: 'h2', text: '3. Thời gian giao' },
      { t: 'p', text: `Đơn xác nhận trước ${todo('giờ chốt đơn trong ngày')} được giao ${todo('thời gian dự kiến')}.` },
      { t: 'h2', text: '4. Kiểm hàng khi nhận' },
      { t: 'p', text: `${todo('quy định kiểm hàng khi nhận, ví dụ có được kiểm tra ngoại quan và mở máy trước khi thanh toán không')}.` },
    ],
  },
  {
    title: 'Chính sách bảo mật',
    slug: 'bao-mat',
    blocks: [
      { t: 'p', text: 'Trang này là mẫu cấu trúc. Cửa hàng cần điền các thông tin trong ngoặc vuông trước khi mở bán.' },
      { t: 'h2', text: '1. Thông tin chúng tôi thu thập' },
      { t: 'p', text: 'Họ tên, số điện thoại, địa chỉ giao hàng và nội dung yêu cầu mà khách nhập khi đặt hàng, gửi yêu cầu build PC hoặc báo giá.' },
      { t: 'h2', text: '2. Mục đích sử dụng' },
      { t: 'ul', items: ['Xử lý đơn hàng và yêu cầu mà khách gửi trên website.', `${todo('các mục đích khác nếu có')}.`] },
      { t: 'h2', text: '3. Lưu trữ và chia sẻ' },
      { t: 'p', text: `Thông tin được lưu tại ${todo('nơi lưu trữ')} trong ${todo('thời gian lưu')}. Chia sẻ cho bên thứ ba: ${todo('có hoặc không, và cho ai')}.` },
      { t: 'h2', text: '4. Quyền của khách hàng' },
      { t: 'p', text: `Khách có quyền yêu cầu xem, sửa hoặc xóa thông tin cá nhân bằng cách liên hệ ${todo('email hoặc số điện thoại')}.` },
    ],
  },
]
