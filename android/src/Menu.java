package top.hero13rine.eatwhat.preview;

import java.io.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class Menu {
  static final class Dish {
    final String id, name, hall, area, stall, image, search;
    final List<String> tags;
    final boolean usual, confirmed;
    final int reference;

    Dish(String line) {
      String[] f = line.split("\t", -1);
      if (f.length != 10) throw new IllegalArgumentException("食库格式不正确");
      id = f[0];
      name = f[1];
      hall = f[2];
      area = f[3];
      stall = f[4];
      tags = f[5].isEmpty() ? Collections.emptyList() : Arrays.asList(f[5].split(" "));
      image = f[6];
      usual = Boolean.parseBoolean(f[7]);
      confirmed = Boolean.parseBoolean(f[8]);
      reference = f[9].isEmpty() ? 0 : Integer.parseInt(f[9]);
      search = normalize(name + " " + area + " " + hall + " " + stall + " " + f[5]);
    }
  }

  final Map<String, Dish> items = new LinkedHashMap<>();
  final Set<String> likes = new HashSet<>();
  final Map<String, Long> last = new HashMap<>();
  String area = "", query = "", tag = "";
  boolean onlyLikes, mild;

  Menu(InputStream stream) throws IOException {
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
      String line;
      while ((line = reader.readLine()) != null) {
        Dish d = new Dish(line);
        if (items.put(d.id, d) != null) throw new IOException("食库编号重复");
      }
    }
  }

  private static String normalize(String value) {
    return Normalizer.normalize(value, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
        .replace("一楼", "1楼").replace("二楼", "2楼").replace("三楼", "3楼")
        .replace("层", "楼").replace(" ", "");
  }

  private static final Pattern WINDOW = Pattern.compile("([0-9]+)(?:-([0-9]+))?号");

  private boolean matches(Dish d) {
    if (onlyLikes && !likes.contains(d.id) || mild && d.tags.contains("香辣")) return false;
    if (!tag.isEmpty() && !d.tags.contains(tag) || !area.isEmpty() && !d.area.equals(area)) return false;
    String words = normalize(query).replace(d.hall, "").replace(d.area, "");
    Matcher window = WINDOW.matcher(words);
    if (window.find()) {
      if (window.group(1).length() > 3) return false;
      int n = Integer.parseInt(window.group(1));
      Matcher range = WINDOW.matcher(d.search);
      if (!range.find() || n < Integer.parseInt(range.group(1))
          || n > Integer.parseInt(range.group(range.group(2) == null ? 1 : 2))) return false;
      words = window.replaceFirst("");
    }
    if (words.isEmpty() || d.search.contains(words)) return true;
    for (String word : query.trim().split("[ ,，、]+")) {
      if (!d.search.contains(normalize(word))) return false;
    }
    return true;
  }

  private int score(Dish d, long now) {
    long age = now - last.getOrDefault(d.id, 0L);
    return (likes.contains(d.id) ? 8 : 0) + (d.usual ? 4 : 0)
        - (last.containsKey(d.id) && age >= 0 && age < 172800000L ? 20 : 0);
  }

  List<Dish> picks(long now) {
    List<Dish> list = new ArrayList<>();
    for (Dish d : items.values()) if (matches(d)) list.add(d);
    list.sort(Comparator.comparingInt(d -> -score(d, now)));
    long day = (now + TimeZone.getDefault().getOffset(now)) / 86400000L;
    for (int start = 0, end; start < list.size(); start = end) {
      end = start + 1;
      while (end < list.size() && score(list.get(start), now) == score(list.get(end), now)) end++;
      Collections.rotate(list.subList(start, end), -(int) (day % (end - start)));
    }
    return list;
  }

  static int cents(String raw) {
    if (raw.isEmpty()) return 0;
    if (!raw.matches("[0-9]{1,3}([.,][0-9]{1,2})?")) return -1;
    int value = new BigDecimal(raw.replace(',', '.')).movePointRight(2).intValueExact();
    return value > 0 && value <= 99900 ? value : -1;
  }

  static String money(long value) {
    return "¥" + BigDecimal.valueOf(value, 2).stripTrailingZeros().toPlainString();
  }
}
