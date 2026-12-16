package top.hero13rine.eatwhat.preview;

import java.io.FileInputStream;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;

public final class MenuTest {
  public static void main(String[] args) throws Exception {
    Menu menu = new Menu(new FileInputStream(args[0]));
    long time = 1800000000000L;
    assert menu.items.size() == 39;
    assert menu.picks(time).get(0).usual;
    menu.area = "竹园";
    assert menu.picks(time).size() == 12;
    menu.area = "";
    menu.query = "老综排骨";
    assert menu.picks(time).size() == 1;
    Menu.Dish ribs = menu.picks(time).get(0);
    assert ribs.name.equals("排骨饭") && ribs.reference == 0 && !ribs.confirmed;
    menu.query = "3号";
    assert menu.picks(time).size() == 1;
    menu.query = "竹园８号";
    assert menu.picks(time).get(0).name.equals("明厨优选");
    menu.query = "";
    menu.likes.add(ribs.id);
    assert menu.picks(time).get(0) == ribs;
    menu.last.put(ribs.id, time);
    assert menu.picks(time).get(38) == ribs;
    assert menu.picks(time + 172800000L).get(0) == ribs;
    menu.onlyLikes = true;
    assert menu.picks(time).size() == 1;
    menu.onlyLikes = false;
    menu.mild = true;
    menu.tag = "香辣";
    assert menu.picks(time).isEmpty();
    assert Menu.cents("") == 0 && Menu.cents("0") == -1 && Menu.cents("999.01") == -1;
    assert Menu.cents("12.345") == -1 && Menu.cents("10.05") == 1005;
    assert Menu.money(1005).equals("¥10.05");
    Menu shared = new Menu(new FileInputStream(args[0]));
    List<String> ids = new ArrayList<>(shared.items.keySet());
    shared.likes.add(ids.get(0));
    shared.last.put(ids.get(1), time);
    List<String> nativeOrder = new ArrayList<>();
    for (Menu.Dish d : shared.picks(time)) nativeOrder.add(d.id);
    assert nativeOrder.equals(Files.readAllLines(Paths.get(args[1]))) : "与网页版基础排序不一致";
    System.out.println("通过 Android 食库、搜索、轮换、收藏、近期记录和金额测试");
  }
}
