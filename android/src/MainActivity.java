package top.hero13rine.eatwhat.preview;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.widget.*;
import java.io.*;
import java.text.SimpleDateFormat;
import java.util.*;
import static android.view.ViewGroup.LayoutParams.*;

public final class MainActivity extends Activity {
  private static final int INK = 0xff372b21, MUTED = 0xff766451, ORANGE = 0xffc83e0d;
  private static final int PAPER = 0xfffcfaf6, PEACH = 0xffffeddf, GREEN = 0xff25634c;
  private static final String SITE = "https://hero13rine.top/eat/";
  private final List<String> records = new ArrayList<>();
  private final android.util.LruCache<String, Bitmap> images = new android.util.LruCache<>(5);
  private Menu menu;
  private SharedPreferences prefs;
  private LinearLayout content;
  private ScrollView scroll;
  private int tab;
  private String selected = "";

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    prefs = getSharedPreferences("meals", MODE_PRIVATE);
    try {
      menu = new Menu(getAssets().open("menu.tsv"));
    } catch (IOException e) {
      setContentView(text("无法读取食库，请重新安装应用。", 17, INK));
      return;
    }
    menu.likes.addAll(prefs.getStringSet("likes", Collections.emptySet()));
    for (String row : prefs.getString("history", "").split("\n")) {
      if (!row.isEmpty()) records.add(row);
    }
    loadHistory();
    if (state != null) {
      tab = state.getInt("tab");
      selected = state.getString("selected", "");
      menu.area = state.getString("area", "");
      menu.query = state.getString("query", "");
      menu.tag = state.getString("tag", "");
      menu.mild = state.getBoolean("mild");
      menu.onlyLikes = state.getBoolean("likes");
    }
    render();
  }

  @Override protected void onSaveInstanceState(Bundle out) {
    super.onSaveInstanceState(out);
    if (menu == null) return;
    out.putInt("tab", tab);
    out.putString("selected", selected);
    out.putString("area", menu.area);
    out.putString("query", menu.query);
    out.putString("tag", menu.tag);
    out.putBoolean("mild", menu.mild);
    out.putBoolean("likes", menu.onlyLikes);
  }

  private int dp(int units) {
    return Math.round(units * getResources().getDisplayMetrics().density);
  }

  private LinearLayout box(boolean row) {
    LinearLayout group = new LinearLayout(this);
    group.setOrientation(row ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
    if (row) group.setGravity(Gravity.CENTER_VERTICAL);
    return group;
  }

  private GradientDrawable shape(int color, int radius) {
    GradientDrawable bg = new GradientDrawable();
    bg.setColor(color);
    bg.setCornerRadius(dp(radius));
    return bg;
  }

  private TextView text(String value, int size, int color) {
    TextView label = new TextView(this);
    label.setText(value);
    label.setTextSize(size);
    label.setTextColor(color);
    label.setPadding(dp(4), dp(4), dp(4), dp(4));
    if (size >= 19) label.setTypeface(Typeface.DEFAULT_BOLD);
    return label;
  }

  private TextView button(String value, int bg, int fg, Runnable click) {
    TextView action = text(value, 15, fg);
    action.setMinHeight(dp(46));
    action.setMinWidth(dp(50));
    action.setGravity(Gravity.CENTER);
    action.setPadding(dp(10), dp(6), dp(10), dp(6));
    action.setTypeface(Typeface.DEFAULT_BOLD);
    action.setFocusable(true);
    action.setBackground(new RippleDrawable(
        android.content.res.ColorStateList.valueOf(0x26000000), shape(bg, 16), shape(Color.WHITE, 16)));
    action.setOnClickListener(v -> click.run());
    return action;
  }

  private void flex(LinearLayout row, View child, float weight) {
    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, WRAP_CONTENT, weight);
    params.setMargins(dp(3), dp(4), dp(3), dp(4));
    row.addView(child, params);
  }

  private void add(View child, int top) {
    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT);
    params.topMargin = dp(top);
    content.addView(child, params);
  }

  private void render() {
    LinearLayout root = box(false);
    root.setBackgroundColor(PAPER);
    root.setFitsSystemWindows(true);
    scroll = new ScrollView(this);
    scroll.setFillViewport(true);
    content = box(false);
    content.setPadding(dp(14), dp(12), dp(14), dp(20));
    scroll.addView(content, MATCH_PARENT, WRAP_CONTENT);
    root.addView(scroll, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));
    LinearLayout nav = box(true);
    nav.setBackgroundColor(Color.WHITE);
    nav.setPadding(dp(8), dp(3), dp(8), dp(3));
    String[] labels = {"今天吃啥", "干饭记录", "更多"};
    for (int i = 0; i < labels.length; i++) {
      int index = i;
      flex(nav, button(labels[i], tab == i ? PEACH : Color.WHITE,
          tab == i ? ORANGE : MUTED, () -> {
            tab = index;
            render();
          }), 1);
    }
    root.addView(nav, MATCH_PARENT, WRAP_CONTENT);
    setContentView(root);
    if (tab == 0) home();
    else if (tab == 1) history();
    else more();
  }

  private void chips(String[] labels, boolean area) {
    HorizontalScrollView strip = new HorizontalScrollView(this);
    strip.setHorizontalScrollBarEnabled(false);
    LinearLayout row = box(true);
    for (int i = 0; i < labels.length; i++) {
      String key = i == 0 ? "" : labels[i];
      boolean checked = (area ? menu.area : menu.tag).equals(key);
      TextView chip = button(labels[i], checked ? (area ? GREEN : ORANGE) : Color.WHITE,
          checked ? Color.WHITE : INK, () -> {
            if (area) menu.area = checked ? "" : key;
            else {
              menu.tag = checked ? "" : key;
              if (menu.tag.equals("香辣")) menu.mild = false;
            }
            selected = "";
            render();
          });
      chip.setSelected(checked);
      LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT);
      params.rightMargin = dp(6);
      row.addView(chip, params);
      if (checked) strip.post(() -> strip.scrollTo(Math.max(0, chip.getLeft() - dp(60)), 0));
    }
    strip.addView(row);
    add(strip, 8);
  }

  private void home() {
    LinearLayout title = box(true);
    flex(title, text("今天吃啥呢？", 24, INK), 1);
    title.addView(button("搜索筛选", Color.WHITE, INK, this::search));
    add(title, 0);
    chips(new String[]{"全部", "竹园", "老综", "新综", "海棠", "丁香"}, true);
    chips(new String[]{"随便", "清淡", "香辣", "高蛋白", "米饭", "面食", "小吃"}, false);
    if (menu.onlyLikes || menu.mild || !menu.query.isEmpty()) {
      String filters = (menu.onlyLikes ? "只看收藏  " : "") + (menu.mild ? "避辣  " : "") + menu.query;
      add(button(filters + "  ×", PEACH, ORANGE, this::clearSearch), 8);
    }
    List<Menu.Dish> choices = menu.picks(System.currentTimeMillis());
    if (choices.isEmpty()) {
      add(text("没有符合条件的菜品", 20, INK), 42);
      add(button("清空筛选", ORANGE, Color.WHITE, () -> {
        menu.area = menu.tag = "";
        clearSearch();
      }), 16);
      return;
    }
    int index = Math.max(0, choices.indexOf(menu.items.get(selected)));
    Menu.Dish dish = choices.get(index);
    selected = dish.id;
    LinearLayout card = box(false);
    card.setBackground(shape(Color.WHITE, 22));
    card.setClipToOutline(true);
    ImageView photo = new ImageView(this);
    photo.setScaleType(ImageView.ScaleType.CENTER_CROP);
    photo.setContentDescription(dish.image.equals("waiting.webp") ? "实拍待补" : dish.name + "示意图");
    photo.setImageBitmap(picture(dish.image));
    int height = getResources().getConfiguration().screenHeightDp;
    card.addView(photo, MATCH_PARENT, dp(Math.max(100, Math.min(255, height - 497))));
    LinearLayout info = box(false);
    info.setPadding(dp(12), dp(10), dp(12), dp(12));
    LinearLayout caption = box(true);
    flex(caption, text(dish.name, 23, INK), 1);
    boolean liked = menu.likes.contains(dish.id);
    caption.addView(button(liked ? "已收藏" : "收藏", PEACH, ORANGE, () -> {
      if (liked) menu.likes.remove(dish.id);
      else menu.likes.add(dish.id);
      prefs.edit().putStringSet("likes", new HashSet<>(menu.likes)).apply();
      render();
    }));
    info.addView(caption);
    info.addView(text(dish.hall + " · " + dish.stall, 15, MUTED));
    String tags = dish.tags.isEmpty() ? "" : String.join("  ", dish.tags) + "  ·  ";
    info.addView(text(tags + (dish.confirmed ? "校方指南" : "在售待核实"), 13, GREEN));
    LinearLayout actions = box(true);
    if (choices.size() > 1) {
      flex(actions, button("换一个", PAPER, INK, () -> {
        selected = choices.get((index + 1) % choices.size()).id;
        render();
      }), 1);
    }
    flex(actions, button("就吃这个", ORANGE, Color.WHITE, () -> confirm(dish)), 1.3f);
    info.addView(actions);
    card.addView(info);
    add(card, 14);
    TextView note = text((index + 1) + " / " + choices.size() + "   ·   "
        + (dish.image.equals("waiting.webp") ? "实拍待补" : "AI 示意图"), 13, MUTED);
    note.setGravity(Gravity.CENTER);
    add(note, 10);
  }

  private Bitmap picture(String file) {
    Bitmap image = images.get(file);
    if (image != null) return image;
    try (InputStream input = getAssets().open(file)) {
      image = BitmapFactory.decodeStream(input);
      if (image != null) images.put(file, image);
      return image;
    } catch (IOException ignored) {
      return null;
    }
  }

  private void clearSearch() {
    menu.query = "";
    menu.onlyLikes = menu.mild = false;
    selected = "";
    render();
  }

  private void search() {
    LinearLayout controls = box(false);
    controls.setPadding(dp(20), dp(8), dp(20), 0);
    EditText input = new EditText(this);
    input.setSingleLine();
    input.setHint("菜名、餐厅或窗口号");
    input.setText(menu.query);
    input.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
    controls.addView(input);
    CheckBox mild = new CheckBox(this);
    mild.setText("避开标记为香辣的菜");
    mild.setChecked(menu.mild);
    controls.addView(mild);
    CheckBox favorites = new CheckBox(this);
    favorites.setText("只看收藏");
    favorites.setChecked(menu.onlyLikes);
    controls.addView(favorites);
    AlertDialog dialog = new AlertDialog.Builder(this).setTitle("搜索筛选").setView(controls)
        .setNeutralButton("重置", (d, which) -> clearSearch())
        .setNegativeButton("取消", null)
        .setPositiveButton("查看结果", (d, which) -> {
          menu.query = input.getText().toString().trim();
          menu.mild = mild.isChecked();
          if (menu.mild && menu.tag.equals("香辣")) menu.tag = "";
          menu.onlyLikes = favorites.isChecked();
          selected = "";
          render();
        }).show();
    input.setOnEditorActionListener((v, action, event) -> {
      dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
      return true;
    });
  }

  private void confirm(Menu.Dish dish) {
    EditText amount = new EditText(this);
    amount.setSingleLine();
    amount.setHint("实付金额，留空只记菜品");
    amount.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
    LinearLayout controls = box(false);
    controls.setPadding(dp(20), 0, dp(20), 0);
    controls.addView(amount);
    AlertDialog dialog = new AlertDialog.Builder(this).setTitle("确认这顿饭")
        .setMessage(dish.name + " · " + dish.hall + "\n" + dish.stall)
        .setView(controls).setNegativeButton("取消", null).setPositiveButton("记下这顿", null).show();
    dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
      int paid = Menu.cents(amount.getText().toString().trim());
      if (paid < 0) {
        amount.setError("实付为 0.01 到 999 元，最多两位小数");
        return;
      }
      records.add(0, System.currentTimeMillis() + "|" + dish.id + "|" + paid);
      saveHistory();
      dialog.dismiss();
      selected = "";
      render();
      Toast.makeText(this, "已记下这顿饭", Toast.LENGTH_SHORT).show();
    });
  }

  private void saveHistory() {
    prefs.edit().putString("history", String.join("\n", records)).apply();
    loadHistory();
  }

  private void loadHistory() {
    menu.last.clear();
    for (String row : records) {
      String[] fields = row.split("[|]");
      menu.last.putIfAbsent(fields[1], Long.parseLong(fields[0]));
    }
  }

  private void history() {
    add(text("干饭记录", 26, INK), 0);
    long total = 0;
    int known = 0;
    for (String row : records) {
      int paid = Integer.parseInt(row.split("[|]")[2]);
      if (paid > 0) known++;
      total += paid;
    }
    TextView summary = text("共 " + records.size() + " 顿   ·   "
        + (known == 0 ? "暂无实付金额" : known + " 笔实付 " + Menu.money(total)), 17, ORANGE);
    summary.setBackground(shape(PEACH, 18));
    summary.setPadding(dp(16), dp(20), dp(16), dp(20));
    add(summary, 10);
    if (records.isEmpty()) add(text("确认就餐后，这里会留下你的第一顿饭。", 15, MUTED), 20);
    SimpleDateFormat clock = new SimpleDateFormat("yyyy/MM/dd  HH:mm", Locale.CHINA);
    int count = 0;
    for (String row : records) {
      if (++count > 100) {
        add(text("列表仅展示最近 100 顿，汇总包含全部记录。", 13, MUTED), 8);
        break;
      }
      String[] fields = row.split("[|]");
      Menu.Dish d = menu.items.get(fields[1]);
      String name = d == null ? "历史菜品" : d.name + " · " + d.hall;
      int paid = Integer.parseInt(fields[2]);
      String when = clock.format(new Date(Long.parseLong(fields[0])));
      TextView entry = button(name + "\n" + when + "   " + (paid > 0 ? Menu.money(paid) : "未记金额"),
          Color.WHITE, INK, () -> new AlertDialog.Builder(this).setTitle("撤销这顿饭？")
              .setMessage(name + "\n" + when).setNegativeButton("保留", null)
              .setPositiveButton("撤销", (dialog, which) -> {
                records.remove(row);
                saveHistory();
                selected = "";
                render();
              }).show());
      entry.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
      entry.setPadding(dp(16), dp(14), dp(16), dp(14));
      add(entry, 10);
    }
  }

  private void openSite(String route) {
    try {
      startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + "#" + route)));
    } catch (ActivityNotFoundException error) {
      Toast.makeText(this, "请安装浏览器后再试", Toast.LENGTH_LONG).show();
    }
  }

  private void more() {
    add(text("Eat What", 27, INK), 0);
    add(text("安卓试用版 0.1.0  ·  西电南校区", 14, MUTED), 4);
    add(text("本机食库已收录 " + menu.items.size() + " 项。请以现场供应、价格和实际口味为准。", 16, INK), 14);
    add(button("浏览器打开美食地图", PEACH, ORANGE, () -> openSite("map")), 18);
    add(button("浏览器打开饭搭子", PEACH, ORANGE, () -> openSite("group")), 10);
    add(button("完整网页版", ORANGE, Color.WHITE, () -> openSite("home")), 10);
    add(text("收藏和就餐记录仅保存在此应用中，与浏览器分开。删除应用会清除本地记录。", 14, MUTED), 14);
    add(text("iOS 和鸿蒙设备可在浏览器打开下方网址。", 15, INK), 14);
    TextView site = text(SITE, 16, GREEN);
    site.setTextIsSelectable(true);
    add(site, 0);
  }
}
