import { Router } from "express";
import Book from "../models/Book.js";

const router = Router();

// Đọc cấu hình tại thời điểm gọi API, sau khi server.js đã nạp dotenv.
function getOllamaConfig() {
  return {
    url: (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, ""),
    model: process.env.OLLAMA_MODEL || "qwen2.5:3b",
  };
}

async function askOllama(messages, { json = false, num_predict = 300 } = {}) {
  const { url, model } = getOllamaConfig();
  let response;
  try {
    response = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        ...(json ? { format: "json" } : {}),
        options: { temperature: 0.2, num_predict },
      }),
    });
  } catch {
    const error = new Error("Không kết nối được Ollama. Hãy mở Ollama và kiểm tra mô hình bằng lệnh ollama list.");
    error.status = 503;
    throw error;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || "Ollama không thể xử lý yêu cầu");
    error.status = response.status;
    throw error;
  }
  return data.message?.content || "";
}

const cleanText = (value, max = 100) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const asNumber = (value) => {
  // JSON null/undefined/chuỗi rỗng nghĩa là không có bộ lọc.
  // Number(null) trả về 0, nếu không chặn sẽ vô tình lọc price/year <= 0.
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

function parseCriteria(raw) {
  const text = String(raw || "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const value = JSON.parse(text);
  return {
    intent: cleanText(value.intent, 20),
    keyword: cleanText(value.keyword, 120),
    category: cleanText(value.category, 80),
    author: cleanText(value.author, 100),
    excludedAuthors: [],
    excludedTitles: [],
    maxPrice: asNumber(value.maxPrice),
    maxPriceExclusive: false,
    minYear: asNumber(value.minYear),
    maxYear: asNumber(value.maxYear),
    onlyAvailable: value.onlyAvailable !== false,
    limit: Math.min(8, Math.max(1, asNumber(value.limit) || 5)),
    clarification: cleanText(value.clarification, 300),
    priceOrder: value.priceOrder === "asc" || value.priceOrder === "desc" ? value.priceOrder : null,
  };
}

// Những ý định có thể xác định chắc chắn bằng quy tắc được xử lý ở backend,
// không giao việc sắp xếp giá hoặc đổi đơn vị tiền cho mô hình ngôn ngữ.

const normalizeForMatch = (value) =>
  String(value || "")
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();

function normalizeQuestionCriteria(question, criteria, authors = [], categories = [], titles = []) {
  const q = String(question || "").trim().toLocaleLowerCase("vi");
  const normalizedQuestion = normalizeForMatch(q);
  const normalizedPhraseQuestion = ` ${normalizedQuestion.replace(/[,.!?;:()[\]{}]/g, " ").replace(/\s+/g, " ").trim()} `;
  const next = { ...criteria, excludedAuthors: [], excludedTitles: [] };

  // Tìm các mệnh đề loại trừ trong câu hỏi đã bỏ dấu để xử lý tiếng Việt ổn định.
  // Ví dụ: "trừ Dế Mèn phiêu lưu ký" và
  // "trừ tất cả sách của tác giả Tô Hoài".
  const exclusionMarkers = [...normalizedQuestion.matchAll(/(?:^|\s)(trừ|tru|ngoai tru|loai tru|khong bao gom|khong ke)(?=\s|$)/gu)]
    .map((match) => ({ start: match.index + (match[0].length - match[1].length), end: match.index + match[0].length }));
  const getExcludedNames = (names, kind) => {
    const found = [];
    for (const rawName of names) {
      if (!rawName) continue;
      const name = normalizeForMatch(rawName);
      if (name.length < (kind === "author" ? 2 : 3)) continue;
      let cursor = 0;
      let matchIndex = -1;
      while ((cursor = normalizedQuestion.indexOf(name, cursor)) !== -1) {
        const marker = [...exclusionMarkers].reverse().find((item) => item.end <= cursor);
        if (marker) {
          const between = normalizedQuestion.slice(marker.end, cursor).trim();
          // Các từ nối/định danh được phép nằm giữa "trừ" và tên cần loại.
          const authorDescriptor = /(?:^|\s)(?:tac gia|nha van)(?:\s|$)/u.test(between) ||
            /(?:^|\s)sach\s+cua(?:\s|$)/u.test(between);
          const titleDescriptor = /(?:^|\s)(?:sach|cuon sach|quyen sach|tac pham)(?:\s|$)/u.test(between) && !authorDescriptor;
          const allowedBetween = /^(?:(?:tat ca|cac|nhung|toan bo|sach|cuon sach|quyen sach|tac pham|cua|tac gia|nha van)\s*)*$/u.test(between);
          const correctKind = kind === "author" ? (authorDescriptor || (!titleDescriptor && between === "")) : !authorDescriptor;
          if (allowedBetween && correctKind) {
            matchIndex = cursor;
            break;
          }
        }
        cursor += Math.max(name.length, 1);
      }
      if (matchIndex >= 0) found.push(String(rawName));
    }
    return found;
  };

  next.excludedAuthors = getExcludedNames(authors, "author");
  next.excludedTitles = getExcludedNames(titles, "title");

  // Nhận diện yêu cầu tìm sách có giá cao/thấp nhất bằng quy tắc chắc chắn.
  const asksMostExpensive = /(?:dat\s+nhat|gia\s+(?:cao|mac|dat)\s+nhat|cao\s+tien\s+nhat)/u.test(normalizedQuestion);
  const asksCheapest = /(?:re\s+nhat|gia\s+(?:thap|re)\s+nhat|gia\s+beo\s+nhat)/u.test(normalizedQuestion);
  if (asksMostExpensive || asksCheapest) {
    next.priceOrder = asksMostExpensive ? "desc" : "asc";
    next.keyword = "";
    next.category = "";
    next.author = "";
    next.maxPrice = null;
    next.minYear = null;
    next.maxYear = null;
    next.onlyAvailable = /con hang|dang ban|co san/u.test(normalizedQuestion);
    next.intent = "search";
  }

  // Nhận diện ngưỡng giá độc lập với kết quả phân tích của Ollama.
  const priceMatch = normalizedQuestion.match(
    /(?:duoi|nho hon|thap hon|it hon|<)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|trieu)?/u
  );
  if (priceMatch) {
    const rawAmount = priceMatch[1];
    let amount = Number(
      rawAmount.includes(".") && /^\d{1,3}(?:\.\d{3})+$/.test(rawAmount)
        ? rawAmount.replace(/\./g, "")
        : rawAmount.replace(",", ".")
    );
    const unit = priceMatch[2] || "";
    if (["k", "nghin", "ngan"].includes(unit)) amount *= 1000;
    if (unit === "trieu") amount *= 1000000;
    if (Number.isFinite(amount)) {
      next.maxPrice = amount;
      next.maxPriceExclusive = true;
      next.keyword = "";
      next.intent = "search";
    }
  }

  const excludedAuthorSet = new Set(next.excludedAuthors.map(normalizeForMatch));
  const matchedAuthor = [...authors]
    .filter((name) => name && !excludedAuthorSet.has(normalizeForMatch(name)) &&
      normalizeForMatch(name).length >= 3 &&
      normalizedPhraseQuestion.includes(` ${normalizeForMatch(name)} `))
    .sort((a, b) => String(b).length - String(a).length)[0];
  const matchedCategory = [...categories]
    .filter((name) => name && normalizeForMatch(name).length >= 3 &&
      normalizedPhraseQuestion.includes(` ${normalizeForMatch(name)} `))
    .sort((a, b) => String(b).length - String(a).length)[0];

  next.author = matchedAuthor ? String(matchedAuthor) : "";
  next.category = matchedCategory ? String(matchedCategory) : "";
  if (matchedAuthor || matchedCategory || next.excludedAuthors.length || next.excludedTitles.length) {
    next.keyword = "";
    next.intent = "search";
  }

  return next;
}

function buildSearchTerms(criteria) {
  // Category và author được lọc bằng hardFilter riêng; không đưa lại vào $or,
  // nếu không truy vấn thể loại sẽ vô tình yêu cầu title/description chứa thể loại đó.
  const value = String(criteria.keyword || "").trim();
  if (!value) return [];
  const terms = new Set([value]);
  // Tách cụm từ khóa để hỗ trợ tìm kiếm gần đúng, nhưng vẫn chấm điểm cụm đầy đủ cao hơn.
  for (const token of value.split(/\s+/).filter((part) => part.length >= 3)) terms.add(token);
  return [...terms].slice(0, 20);
}

function scoreBook(book, criteria, terms) {
  const title = String(book.title || "").toLocaleLowerCase("vi");
  const author = String(book.author || "").toLocaleLowerCase("vi");
  const category = String(book.category || "").toLocaleLowerCase("vi");
  const description = String(book.description || "").toLocaleLowerCase("vi");
  let score = 0;
  const keyword = criteria.keyword.toLocaleLowerCase("vi");
  const wantedAuthor = criteria.author.toLocaleLowerCase("vi");
  const wantedCategory = criteria.category.toLocaleLowerCase("vi");
  if (keyword && title.includes(keyword)) score += 100;
  if (keyword && author.includes(keyword)) score += 90;
  if (keyword && category.includes(keyword)) score += 75;
  if (keyword && description.includes(keyword)) score += 60;
  if (wantedAuthor && author.includes(wantedAuthor)) score += 120;
  if (wantedCategory && category.includes(wantedCategory)) score += 110;
  for (const term of terms) {
    const t = term.toLocaleLowerCase("vi");
    if (title.includes(t)) score += 25;
    if (author.includes(t)) score += 30;
    if (category.includes(t)) score += 28;
    if (description.includes(t)) score += 12;
  }
  return score;
}

async function findBooks(criteria) {
  const hardFilter = {};
  if (criteria.onlyAvailable) hardFilter.quantity = { $gt: 0 };
  if (criteria.maxPrice !== null && criteria.maxPrice >= 0) {
    hardFilter.price = {
      ...(hardFilter.price || {}),
      [criteria.maxPriceExclusive ? "$lt" : "$lte"]: criteria.maxPrice,
    };
  }
  if (criteria.minYear !== null) {
    hardFilter.year = { ...(hardFilter.year || {}), $gte: criteria.minYear };
  }
  if (criteria.maxYear !== null) {
    hardFilter.year = { ...(hardFilter.year || {}), $lte: criteria.maxYear };
  }
  if (criteria.category) {
    hardFilter.category = new RegExp(`^${escapeRegex(criteria.category)}$`, "i");
  }
  if (criteria.author) {
    hardFilter.author = new RegExp(`^${escapeRegex(criteria.author)}$`, "i");
  }
  const exclusionConditions = [];
  for (const author of criteria.excludedAuthors || []) {
    exclusionConditions.push({ author: new RegExp(`^${escapeRegex(author)}$`, "i") });
  }
  for (const title of criteria.excludedTitles || []) {
    exclusionConditions.push({ title: new RegExp(`^${escapeRegex(title)}$`, "i") });
  }
  if (exclusionConditions.length) hardFilter.$nor = exclusionConditions;

  // Với yêu cầu đắt nhất/rẻ nhất, để MongoDB sắp xếp trên toàn bộ tập dữ liệu
  // thay vì chỉ sắp xếp một tập ứng viên giới hạn.
  if (criteria.priceOrder === "desc" || criteria.priceOrder === "asc") {
    const result = await Book.find(hardFilter)
      .select("title author category year price quantity description image")
      .sort({ price: criteria.priceOrder === "desc" ? -1 : 1, _id: 1 })
      .limit(1)
      .lean();
    return result.map((book) => ({ ...book, _id: String(book._id) }));
  }

  const terms = buildSearchTerms(criteria);
  let query = { ...hardFilter };
  if (terms.length) {
    const regexes = terms.map((term) => new RegExp(escapeRegex(term), "i"));
    // Không tìm lại category/author bằng OR khi chúng đã là điều kiện lọc cứng.
    query.$or = regexes.flatMap((rx) => [
      { title: rx }, { description: rx },
      ...(criteria.author ? [] : [{ author: rx }]),
      ...(criteria.category ? [] : [{ category: rx }]),
    ]);
  }

  // Không AND cứng keyword + category + author: chỉ cần một trường văn bản phù hợp
  // là sách được đưa vào tập ứng viên; bộ chấm điểm sẽ ưu tiên kết quả sát nhất.
  let candidates = await Book.find(query)
    .select("title author category year price quantity description image")
    .limit(300)
    .lean();

  // Nếu mô hình phân tích sai hoặc cụm từ quá hẹp, thử lại bằng các điều kiện
  // giá/năm/tồn kho và những trường phân loại rõ ràng, không bỏ điều kiện số.
  if (!candidates.length && (criteria.category || criteria.author)) {
    const fallbackOr = [];
    if (criteria.category) fallbackOr.push({ category: new RegExp(escapeRegex(criteria.category), "i") });
    if (criteria.author) fallbackOr.push({ author: new RegExp(escapeRegex(criteria.author), "i") });
    candidates = await Book.find({ ...hardFilter, $or: fallbackOr })
      .select("title author category year price quantity description image")
      .limit(300)
      .lean();
  }

  const ranked = candidates.map((book) => ({ book, score: scoreBook(book, criteria, terms) }));
  ranked.sort((a, b) => b.score - a.score || (b.book.quantity || 0) - (a.book.quantity || 0));
  return ranked.slice(0, criteria.limit)
    .map(({ book }) => ({ ...book, _id: String(book._id) }));
}

// AI phân tích câu hỏi; truy vấn MongoDB luôn do backend tạo và kiểm soát.
router.post("/recommend", async (req, res) => {
  const question = cleanText(req.body?.message, 1000);
  if (!question) return res.status(400).json({ message: "Vui lòng nhập câu hỏi." });

  let criteria;
  let extractionAvailable = true;
  try {
    const extraction = await askOllama([
      {
        role: "system",
        content: `Bạn phân tích nhu cầu tìm sách từ câu hỏi tiếng Việt. Chỉ trả về JSON đúng cấu trúc:
{"intent":"recommend|search|ask|other","keyword":"","category":"","author":"","maxPrice":null,"minYear":null,"maxYear":null,"onlyAvailable":true,"limit":5,"clarification":""}
Quy tắc: keyword là tên sách hoặc chủ đề cốt lõi, không chép các từ yêu cầu chung như tìm/giới thiệu/sách. category chỉ điền khi người dùng nêu thể loại hoặc suy ra rõ. author chỉ điền khi có tên tác giả. Không tự đặt giới hạn giá/năm. Giá là VND; phải đổi 50k thành 50000, 100k thành 100000, 1 triệu thành 1000000. Nếu không có giới hạn thì maxPrice phải là null, không được trả về 0. Mặc định onlyAvailable=true. Không yêu cầu keyword, category và author đồng thời phải khớp; backend sẽ tìm trên các trường văn bản. Nếu câu hỏi có thể tìm kiếm được, không chọn intent ask. Không tạo MongoDB query và không thêm trường khác.`,
      },
      { role: "user", content: question },
    ], { json: true, num_predict: 250 });
    criteria = parseCriteria(extraction);
  } catch (error) {
    // Ollama tạm thời không chạy: vẫn thử tìm sách bằng câu hỏi gốc để người dùng
    // có thể kiểm tra dữ liệu MongoDB, thay vì mất hoàn toàn chức năng tìm kiếm.
    extractionAvailable = false;
    console.warn("Chatbot không phân tích được bằng Ollama, dùng tìm kiếm từ khóa:", error.message);
    criteria = {
      intent: "search", keyword: question, category: "", author: "",
      excludedAuthors: [], excludedTitles: [],
      maxPrice: null, minYear: null, maxYear: null, onlyAvailable: true,
      limit: 5, clarification: "",
    };
  }

  try {
    const [authors, categories, titles] = await Promise.all([
      Book.distinct("author"),
      Book.distinct("category"),
      Book.distinct("title"),
    ]);
    criteria = normalizeQuestionCriteria(question, criteria, authors, categories, titles);
  } catch (error) {
    console.warn("Không đọc được danh sách tác giả/thể loại để chuẩn hóa câu hỏi:", error.message);
    criteria = normalizeQuestionCriteria(question, criteria);
  }

  if (criteria.intent === "ask" && !criteria.keyword && !criteria.category && !criteria.author &&
      criteria.maxPrice === null && criteria.minYear === null && criteria.maxYear === null && !criteria.priceOrder) {
    return res.json({
      message: criteria.clarification || "Bạn muốn tìm sách theo chủ đề, tác giả hay mức giá nào?",
      books: [],
    });
  }

  try {
    const books = await findBooks(criteria);
    console.info("[Chatbot] MongoDB search", {
      database: Book.db?.name || "unknown",
      author: criteria.author || null,
      excludedAuthors: criteria.excludedAuthors || [],
      excludedTitles: criteria.excludedTitles || [],
      category: criteria.category || null,
      maxPrice: criteria.maxPrice,
      priceOrder: criteria.priceOrder,
      found: books.length,
    });
    if (!books.length) {
      return res.json({
        message: "Mình chưa tìm thấy sách khớp với yêu cầu trong kho hiện tại. Bạn thử tên tác giả, thể loại hoặc từ khóa ngắn hơn nhé.",
        books: [],
      });
    }

    const fallbackAnswer = criteria.priceOrder === "desc"
      ? `Cuốn sách có giá cao nhất trong kho là ${books[0].title} (${new Intl.NumberFormat("vi-VN").format(books[0].price)} đồng).`
      : criteria.priceOrder === "asc"
        ? `Cuốn sách có giá thấp nhất trong kho là ${books[0].title} (${new Intl.NumberFormat("vi-VN").format(books[0].price)} đồng).`
        : `Mình tìm thấy ${books.length} cuốn sách trong kho phù hợp với yêu cầu của bạn.`;
    if (!extractionAvailable) {
      return res.json({ message: fallbackAnswer, books });
    }

    let answer = fallbackAnswer;
    if (criteria.priceOrder) {
      return res.json({ message: fallbackAnswer, books });
    }
    // Với bộ lọc cấu trúc (giá/tác giả/thể loại), dùng thông báo do backend tạo
    // để mô hình không diễn giải sai hoặc nhắc thêm sách ngoài các thẻ kết quả.
    if (criteria.maxPrice !== null || criteria.author || criteria.category) {
      const parts = [];
      if (criteria.author) parts.push(`của tác giả ${criteria.author}`);
      if (criteria.category) parts.push(`thuộc thể loại ${criteria.category}`);
      if (criteria.maxPrice !== null) {
        parts.push(`có giá ${criteria.maxPriceExclusive ? "dưới" : "không vượt quá"} ${new Intl.NumberFormat("vi-VN").format(criteria.maxPrice)} đồng`);
      }
      return res.json({
        message: `Mình tìm thấy ${books.length} cuốn sách ${parts.join(" và ")} trong kho.`,
        books,
      });
    }
    try {
      answer = await askOllama([
        {
          role: "system",
          content: "Bạn là trợ lý tư vấn sách thân thiện bằng tiếng Việt. Chỉ tư vấn dựa trên danh sách sách được cung cấp. Nêu lý do phù hợp; không bịa tên sách, nội dung, giá hoặc số lượng. Các thẻ sách sẽ hiển thị bên dưới nên không cần chép lại toàn bộ thông tin.",
        },
        {
          role: "user",
          content: JSON.stringify({
            question,
            books: books.map(({ title, author, category, year, price, quantity, description }) =>
              ({ title, author, category, year, price, quantity, description })),
          }),
        },
      ], { num_predict: 220 }) || fallbackAnswer;
    } catch (error) {
      // Không để lỗi tạo lời giải thích làm mất các sách đã truy vấn được.
      console.warn("Không tạo được lời giải thích AI; trả kết quả MongoDB:", error.message);
    }
    return res.json({ message: answer, books });
  } catch (error) {
    console.error("MongoDB chatbot search error:", error.message);
    return res.status(500).json({ message: "Không thể tìm sách trong cơ sở dữ liệu. Hãy kiểm tra kết nối MongoDB và log backend." });
  }
});

export default router;
