import React from 'react';
import { BookOpen, ShieldCheck, X } from 'lucide-react';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#16110E] border border-[#D4AF37]/30 overflow-hidden shadow-2xl">
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#1E1612] border-b border-[#D4AF37]/20 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#EAB308]" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#FCFBF7]">
              Luật Chơi Sâm Lốc & Bảo Mật Chống Gian Lận
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="h-9 w-9 rounded-lg bg-[#2A201B] hover:bg-[#382B24] border border-[#D4AF37]/20 flex items-center justify-center text-[#E5DEC9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-5 sm:p-6 space-y-5 text-sm text-[#D7D2C5] leading-relaxed">
          <section className="space-y-2">
            <h3 className="font-display text-base font-bold text-[#F5E6B8]">
              1. Quy Tắc Cơ Bản Sâm Lốc (10 lá)
            </h3>
            <ul className="space-y-1.5 list-disc pl-5 text-xs sm:text-sm">
              <li>
                Mỗi người chơi được chia <strong>10 lá bài</strong>. Thứ tự sức mạnh từ nhỏ đến lớn:{' '}
                <strong className="font-mono-num text-[#EAB308]">3 &lt; 4 &lt; 5 &lt; 6 &lt; 7 &lt; 8 &lt; 9 &lt; 10 &lt; J &lt; Q &lt; K &lt; A &lt; 2</strong>.
              </li>
              <li>
                <strong>Không tính chất (♠ ♣ ♦ ♥)</strong>: Lá hoặc bộ chặn phải có giá trị lớn hơn hẳn.
              </li>
              <li>
                <strong>Các bộ hợp lệ</strong>: Lá lẻ, Đôi, Sám cô (3 lá giống nhau), Sảnh (từ 3 lá liên tiếp trở lên — chấp nhận <span className="font-mono-num">A-2-3</span> và <span className="font-mono-num">Q-K-A</span>, cấm <span className="font-mono-num">K-A-2</span>), và Tứ quý.
              </li>
              <li>
                <strong>Chặt Heo (2)</strong>: Tứ quý chặt được 1 lá 2 hoặc Tứ quý nhỏ hơn — ăn nóng <strong>10 × mức cược</strong> ngay lập tức!
              </li>
              <li>
                <strong>Báo Sâm (Xin làng)</strong>: Đầu ván có 12 giây để Báo Sâm. Thành công ăn <strong>20 × mức cược</strong> mỗi nhà; bị chặn sẽ <strong>Đền Sâm</strong> toàn bộ cho người chặn.
              </li>
              <li>
                <strong>Báo 1 lá & Thối 2</strong>: Khi nhà dưới còn 1 lá, nếu đánh lẻ bạn bắt buộc phải đánh lá lớn nhất trên tay. Không được kết thúc ván bằng lá 2 (Thối 2 phạt 5 × mức cược; Cóng chưa đánh lá nào phạt 15 × mức cược).
              </li>
              <li>
                <strong>Ăn trắng</strong>: Sảnh rồng 10 lá, Tứ quý 2, 10 lá đồng màu đỏ/đen, 5 đôi hoặc 3 sám cô — thắng ngay đầu ván (×20 mức cược).
              </li>
            </ul>
          </section>

          <section className="space-y-2 pt-3 border-t border-[#D4AF37]/15">
            <div className="flex items-center gap-2 text-[#34D399]">
              <ShieldCheck className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-[#FCFBF7]">
                2. Hệ Thống Chống Gian Lận & Minh Bạch
              </h3>
            </div>
            <ul className="space-y-1.5 list-disc pl-5 text-xs sm:text-sm">
              <li>
                <strong>Máy chủ giữ toàn quyền (Server-Authoritative)</strong>: Bộ bài, chia bài, kiểm tra hợp lệ từng lượt và cộng/trừ chip được xử lý 100% trên máy chủ. Trình duyệt đối thủ không bao giờ nhận được dữ liệu bài trên tay bạn.
              </li>
              <li>
                <strong>Cam kết mật mã SHA-256 (Provably Fair)</strong>: Trước khi đánh, máy chủ tráo bài bằng bộ sinh số ngẫu nhiên mật mã CSPRNG và công bố mã băm SHA-256. Sau ván đấu, mã Seed và thứ tự 52 lá được mở khóa trong mục <em>Lịch Sử Ván Cược</em> để bạn tự kiểm chứng trên trình duyệt.
              </li>
              <li>
                <strong>Bảo vệ phòng & chống spam</strong>: Mật khẩu phòng được băm bằng thuật toán <code className="font-mono-num text-[#EAB308]">scrypt</code> kết hợp muối ngẫu nhiên. Hệ thống tự động chặn thao tác sai lượt, giả mạo lá bài và chống thử mật khẩu hàng loạt.
              </li>
              <li>
                <strong>Minh bạch Quỹ Chip</strong>: Chủ phòng cài đặt số chip khởi đầu và duyệt trực tiếp mọi yêu cầu xin thêm chip; mọi giao dịch đều lưu công khai trong sổ quỹ của bàn.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
