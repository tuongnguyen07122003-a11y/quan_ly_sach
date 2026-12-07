import mongoose from "mongoose";
import dotenv from "dotenv";
import Book from "./models/Book.js";

dotenv.config();

// 50 sách bổ sung. Ảnh bìa được nhúng bằng URL công khai của Open Library Covers API.
// Script chỉ thêm sách chưa tồn tại theo title, không xóa/sửa dữ liệu hiện có.
const books = [
  { title: "1984", author: "George Orwell", category: "Tiểu thuyết", year: 1949, price: 95000, quantity: 6, isbn: "9780451524935", description: "Tiểu thuyết phản địa đàng về xã hội bị giám sát và kiểm soát toàn diện." },
  { title: "Trại súc vật", author: "George Orwell", category: "Tiểu thuyết", year: 1945, price: 78000, quantity: 5, isbn: "9780451526342", description: "Ngụ ngôn chính trị về quyền lực, sự tha hóa và bất bình đẳng." },
  { title: "Đại gia Gatsby", author: "F. Scott Fitzgerald", category: "Tiểu thuyết", year: 1925, price: 105000, quantity: 4, isbn: "9780743273565", description: "Bức tranh về giấc mơ Mỹ, tình yêu và sự giàu có trong xã hội Mỹ thập niên 1920." },
  { title: "Giết con chim nhại", author: "Harper Lee", category: "Tiểu thuyết", year: 1960, price: 135000, quantity: 5, isbn: "9780061120084", description: "Câu chuyện về công lý, lòng trắc ẩn và định kiến qua góc nhìn của một cô bé." },
  { title: "Kiêu hãnh và định kiến", author: "Jane Austen", category: "Tiểu thuyết", year: 1813, price: 99000, quantity: 7, isbn: "9780141439518", description: "Tác phẩm kinh điển về tình yêu, hôn nhân và những định kiến xã hội." },
  { title: "Người Hobbit", author: "J.R.R. Tolkien", category: "Giả tưởng", year: 1937, price: 145000, quantity: 4, isbn: "9780547928227", description: "Cuộc phiêu lưu kỳ thú của Bilbo Baggins cùng đoàn người lùn." },
  { title: "Chúa tể những chiếc nhẫn", author: "J.R.R. Tolkien", category: "Giả tưởng", year: 1954, price: 220000, quantity: 3, isbn: "9780544003415", description: "Thiên sử thi giả tưởng về hành trình phá hủy chiếc nhẫn quyền lực." },
  { title: "Bắt trẻ đồng xanh", author: "J.D. Salinger", category: "Tiểu thuyết", year: 1951, price: 112000, quantity: 5, isbn: "9780316769488", description: "Hành trình của một thiếu niên giữa cảm giác lạc lõng và trưởng thành." },
  { title: "Hoàng tử bé", author: "Antoine de Saint-Exupéry", category: "Thiếu nhi", year: 1943, price: 69000, quantity: 9, isbn: "9780156012195", description: "Câu chuyện giàu triết lý về tình yêu, tình bạn và cách nhìn thế giới." },
  { title: "Atomic Habits – Thay đổi tí hon, hiệu quả bất ngờ", author: "James Clear", category: "Kỹ năng sống", year: 2018, price: 150000, quantity: 8, isbn: "9780735211292", description: "Phương pháp xây dựng thói quen tốt và loại bỏ thói quen xấu bằng thay đổi nhỏ." },
  { title: "Deep Work – Làm ra làm, chơi ra chơi", author: "Cal Newport", category: "Kỹ năng sống", year: 2016, price: 145000, quantity: 5, isbn: "9781455586691", description: "Hướng dẫn rèn luyện khả năng tập trung sâu trong môi trường nhiều xao nhãng." },
  { title: "Nghĩ giàu và làm giàu", author: "Napoleon Hill", category: "Kinh doanh", year: 1937, price: 89000, quantity: 7, isbn: "9781585424337", description: "Những nguyên tắc tư duy và hành động hướng tới mục tiêu thành công." },
  { title: "Người giàu có nhất thành Babylon", author: "George S. Clason", category: "Tài chính", year: 1926, price: 82000, quantity: 6, isbn: "9780451205360", description: "Các bài học quản lý tiền bạc được kể qua những câu chuyện ở Babylon cổ đại." },
  { title: "Đắc nhân tâm – Bản tiếng Anh", author: "Dale Carnegie", category: "Kỹ năng sống", year: 1936, price: 125000, quantity: 4, isbn: "9780671027032", description: "Các nguyên tắc giao tiếp và xây dựng quan hệ với người khác." },
  { title: "Sức mạnh của thói quen", author: "Charles Duhigg", category: "Kỹ năng sống", year: 2012, price: 128000, quantity: 5, isbn: "9780812981605", description: "Giải thích cơ chế hình thành thói quen và cách thay đổi chúng." },
  { title: "Tư duy nhanh và chậm", author: "Daniel Kahneman", category: "Tâm lý học", year: 2011, price: 175000, quantity: 4, isbn: "9780374533557", description: "Khám phá hai hệ thống tư duy ảnh hưởng đến phán đoán và quyết định." },
  { title: "Đi tìm lẽ sống", author: "Viktor E. Frankl", category: "Tâm lý học", year: 1946, price: 99000, quantity: 8, isbn: "9780807014295", description: "Tác phẩm về ý nghĩa cuộc sống và sức mạnh tinh thần trước nghịch cảnh." },
  { title: "Khởi nghiệp tinh gọn", author: "Eric Ries", category: "Kinh doanh", year: 2011, price: 155000, quantity: 3, isbn: "9780307887894", description: "Phương pháp thử nghiệm nhanh, học hỏi từ khách hàng và phát triển sản phẩm." },
  { title: "Zero to One", author: "Peter Thiel", category: "Kinh doanh", year: 2014, price: 138000, quantity: 4, isbn: "9780804139298", description: "Bàn về đổi mới sáng tạo và xây dựng doanh nghiệp tạo ra giá trị mới." },
  { title: "Clean Architecture", author: "Robert C. Martin", category: "Công nghệ", year: 2017, price: 390000, quantity: 3, isbn: "9780134494166", description: "Các nguyên tắc thiết kế kiến trúc phần mềm độc lập và dễ bảo trì." },
  { title: "Design Patterns", author: "Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides", category: "Công nghệ", year: 1994, price: 450000, quantity: 2, isbn: "9780201633610", description: "Tập hợp các mẫu thiết kế hướng đối tượng kinh điển." },
  { title: "The Pragmatic Programmer", author: "David Thomas, Andrew Hunt", category: "Công nghệ", year: 2019, price: 420000, quantity: 3, isbn: "9780135957059", description: "Kinh nghiệm và thực hành giúp lập trình viên làm việc hiệu quả hơn." },
  { title: "You Don't Know JS Yet", author: "Kyle Simpson", category: "Công nghệ", year: 2020, price: 260000, quantity: 4, isbn: "9781091210097", description: "Chuỗi sách đi sâu vào cơ chế và các khái niệm cốt lõi của JavaScript." },
  { title: "Python Crash Course", author: "Eric Matthes", category: "Công nghệ", year: 2019, price: 350000, quantity: 3, isbn: "9781593279288", description: "Giáo trình thực hành Python qua bài tập và dự án nhỏ." },
  { title: "Learning Python", author: "Mark Lutz", category: "Công nghệ", year: 2013, price: 520000, quantity: 2, isbn: "9781449355739", description: "Tài liệu chuyên sâu về ngôn ngữ lập trình Python." },
  { title: "Fluent Python", author: "Luciano Ramalho", category: "Công nghệ", year: 2015, price: 480000, quantity: 2, isbn: "9781491946008", description: "Hướng dẫn sử dụng hiệu quả các tính năng nâng cao của Python." },
  { title: "Grokking Algorithms", author: "Aditya Bhargava", category: "Công nghệ", year: 2016, price: 290000, quantity: 4, isbn: "9781617292231", description: "Giải thích thuật toán và cấu trúc dữ liệu bằng hình minh họa dễ hiểu." },
  { title: "Introduction to Algorithms", author: "Thomas H. Cormen và cộng sự", category: "Công nghệ", year: 2022, price: 690000, quantity: 1, isbn: "9780262046305", description: "Giáo trình toàn diện về thiết kế và phân tích thuật toán." },
  { title: "Database System Concepts", author: "Abraham Silberschatz và cộng sự", category: "Công nghệ", year: 2019, price: 560000, quantity: 2, isbn: "9780078022159", description: "Kiến thức nền tảng về mô hình dữ liệu, SQL và hệ quản trị cơ sở dữ liệu." },
  { title: "Computer Networking: A Top-Down Approach", author: "James Kurose, Keith Ross", category: "Công nghệ", year: 2021, price: 510000, quantity: 2, isbn: "9780136681557", description: "Giới thiệu mạng máy tính từ ứng dụng đến các tầng giao thức bên dưới." },
  { title: "Operating System Concepts", author: "Abraham Silberschatz và cộng sự", category: "Công nghệ", year: 2018, price: 590000, quantity: 2, isbn: "9781119800361", description: "Giáo trình về tiến trình, bộ nhớ, hệ thống tệp và quản lý tài nguyên." },
  { title: "Artificial Intelligence: A Modern Approach", author: "Stuart Russell, Peter Norvig", category: "Công nghệ", year: 2021, price: 750000, quantity: 1, isbn: "9780134610993", description: "Giáo trình tổng quan về trí tuệ nhân tạo và các phương pháp hiện đại." },
  { title: "The Design of Everyday Things", author: "Don Norman", category: "Thiết kế", year: 2013, price: 235000, quantity: 3, isbn: "9780465050659", description: "Nguyên tắc thiết kế sản phẩm dễ hiểu, dễ sử dụng và thân thiện." },
  { title: "Homo Deus: Lược sử tương lai", author: "Yuval Noah Harari", category: "Lịch sử", year: 2015, price: 195000, quantity: 4, isbn: "9780062464316", description: "Khảo sát những viễn cảnh tương lai của nhân loại trong thời đại công nghệ." },
  { title: "21 bài học cho thế kỷ 21", author: "Yuval Noah Harari", category: "Lịch sử", year: 2018, price: 185000, quantity: 4, isbn: "9780525512172", description: "Những vấn đề lớn về công nghệ, chính trị, thông tin và xã hội hiện đại." },
  { title: "Educated – Người đàn bà không chịu khuất phục", author: "Tara Westover", category: "Hồi ký", year: 2018, price: 165000, quantity: 3, isbn: "9780399590504", description: "Hồi ký về hành trình tự học và tìm kiếm bản sắc của tác giả." },
  { title: "Becoming – Chất Michelle", author: "Michelle Obama", category: "Hồi ký", year: 2018, price: 210000, quantity: 3, isbn: "9781524763138", description: "Hồi ký về tuổi thơ, gia đình, sự nghiệp và những trải nghiệm của Michelle Obama." },
  { title: "Khi hơi thở hóa thinh không", author: "Paul Kalanithi", category: "Hồi ký", year: 2016, price: 119000, quantity: 5, isbn: "9780812988406", description: "Hồi ký của một bác sĩ giải phẫu thần kinh suy ngẫm về sự sống và cái chết." },
  { title: "Kẻ trộm sách", author: "Markus Zusak", category: "Tiểu thuyết", year: 2005, price: 155000, quantity: 4, isbn: "9780375842207", description: "Câu chuyện về cô bé yêu sách trong nước Đức thời Chiến tranh thế giới thứ hai." },
  { title: "Người đua diều", author: "Khaled Hosseini", category: "Tiểu thuyết", year: 2003, price: 129000, quantity: 5, isbn: "9781594631931", description: "Câu chuyện về tình bạn, lỗi lầm và sự chuộc lỗi tại Afghanistan." },
  { title: "Ngàn mặt trời rực rỡ", author: "Khaled Hosseini", category: "Tiểu thuyết", year: 2007, price: 139000, quantity: 4, isbn: "9781594489501", description: "Số phận của hai người phụ nữ giữa biến động lịch sử Afghanistan." },
  { title: "Rừng Na Uy", author: "Haruki Murakami", category: "Tiểu thuyết", year: 1987, price: 145000, quantity: 4, isbn: "9780375704024", description: "Tiểu thuyết về tuổi trẻ, tình yêu, mất mát và sự trưởng thành." },
  { title: "Kafka bên bờ biển", author: "Haruki Murakami", category: "Tiểu thuyết", year: 2002, price: 175000, quantity: 3, isbn: "9781400079278", description: "Tiểu thuyết giàu yếu tố huyền ảo với hai tuyến truyện đan xen." },
  { title: "Thư viện nửa đêm", author: "Matt Haig", category: "Giả tưởng", year: 2020, price: 149000, quantity: 5, isbn: "9780525559474", description: "Một thư viện kỳ lạ mở ra những cuộc đời khác nhau mà nhân vật có thể đã sống." },
  { title: "Where the Crawdads Sing", author: "Delia Owens", category: "Tiểu thuyết", year: 2018, price: 169000, quantity: 3, isbn: "9780735219090", description: "Tiểu thuyết kết hợp bí ẩn điều tra và câu chuyện trưởng thành giữa thiên nhiên." },
  { title: "Bệnh nhân im lặng", author: "Alex Michaelides", category: "Trinh thám", year: 2019, price: 159000, quantity: 4, isbn: "9781250301697", description: "Tiểu thuyết tâm lý trinh thám về một nữ họa sĩ ngừng nói sau biến cố." },
  { title: "Mật mã Da Vinci", author: "Dan Brown", category: "Trinh thám", year: 2003, price: 149000, quantity: 5, isbn: "9780307474278", description: "Cuộc truy tìm bí mật lịch sử qua những biểu tượng và mật mã." },
  { title: "Cô gái có hình xăm rồng", author: "Stieg Larsson", category: "Trinh thám", year: 2005, price: 189000, quantity: 3, isbn: "9780307454546", description: "Vụ mất tích bí ẩn mở ra cuộc điều tra đầy nguy hiểm." },
  { title: "Xứ cát", author: "Frank Herbert", category: "Khoa học viễn tưởng", year: 1965, price: 175000, quantity: 4, isbn: "9780441172719", description: "Thiên sử thi khoa học viễn tưởng về quyền lực, sinh thái và số phận." },
  { title: "Foundation – Nền tảng", author: "Isaac Asimov", category: "Khoa học viễn tưởng", year: 1951, price: 135000, quantity: 4, isbn: "9780553293357", description: "Câu chuyện về nỗ lực gìn giữ tri thức khi một đế chế thiên hà suy tàn." },
];

async function run() {
  if (!process.env.MONGO_URI) throw new Error("Thiếu MONGO_URI trong file server/.env");
  await mongoose.connect(process.env.MONGO_URI);
  let added = 0;
  let skipped = 0;
  for (const book of books) {
    const image = `https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg`;
    const result = await Book.updateOne(
      { title: book.title },
      { $setOnInsert: { ...book, image } },
      { upsert: true }
    );
    if (result.upsertedCount) added += 1;
    else skipped += 1;
  }
  console.log(`Hoàn tất: thêm ${added} sách mới, bỏ qua ${skipped} sách đã tồn tại. Tổng số mẫu trong script: ${books.length}.`);
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error("Không thể nạp sách:", error.message);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
