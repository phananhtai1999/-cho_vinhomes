import 'package:flutter/material.dart';

void main() => runApp(const ChoVinhomesApp());

const red = Color(0xFFC91D22);
const gold = Color(0xFFFFD34E);

class ChoVinhomesApp extends StatelessWidget {
  const ChoVinhomesApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Chợ Vinhomes',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: red, primary: red),
        scaffoldBackgroundColor: const Color(0xFFFFFBF5),
        appBarTheme: const AppBarTheme(
          backgroundColor: red,
          foregroundColor: Colors.white,
          centerTitle: false,
        ),
        useMaterial3: true,
      ),
      home: const MarketHome(),
    );
  }
}

class Stall {
  final String name, owner, category;
  final int products;
  const Stall(this.name, this.owner, this.category, this.products);
}

const stalls = [
  Stall('Sạp 001', 'Cư dân Minh Anh', 'Thời trang', 85),
  Stall('Sạp 002', 'Cư dân Hoàng Nam', 'Đồ gia dụng', 62),
  Stall('Sạp 003', 'Cư dân Thu Hà', 'Thực phẩm', 94),
  Stall('Sạp 004', 'Cư dân Quốc Bảo', 'Mỹ phẩm', 40),
  Stall('Sạp 005', 'Cư dân Ngọc Mai', 'Đồ mẹ và bé', 28),
  Stall('Sạp 006', 'Cư dân Anh Tuấn', 'Điện tử', 51),
];

class MarketHome extends StatefulWidget {
  const MarketHome({super.key});
  @override
  State<MarketHome> createState() => _MarketHomeState();
}

class _MarketHomeState extends State<MarketHome> {
  int tab = 0;
  String query = '';
  final pages = const ['Trang chủ', 'Sạp hàng', 'Đăng bán', 'Tin nhắn', 'Tài khoản'];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Row(children: [
          Icon(Icons.storefront, color: gold),
          SizedBox(width: 9),
          Text('CHỢ VINHOMES', style: TextStyle(fontWeight: FontWeight.w900)),
        ]),
        actions: [IconButton(onPressed: () {}, icon: const Icon(Icons.notifications_none))],
      ),
      body: IndexedStack(
        index: tab,
        children: [
          _home(),
          _stalls(),
          const SellerPage(),
          const PlaceholderPage(title: 'Tin nhắn', subtitle: 'Khu vực trò chuyện giữa người mua và người bán.'),
          const AccountPage(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (v) => setState(() => tab = v),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Trang chủ'),
          NavigationDestination(icon: Icon(Icons.store_outlined), selectedIcon: Icon(Icons.store), label: 'Sạp hàng'),
          NavigationDestination(icon: Icon(Icons.add_box_outlined), selectedIcon: Icon(Icons.add_box), label: 'Đăng bán'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), label: 'Tin nhắn'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'Tài khoản'),
        ],
      ),
    );
  }

  Widget _home() => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          gradient: const LinearGradient(colors: [red, Color(0xFF9F1018)]),
          borderRadius: BorderRadius.circular(20),
        ),
        child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('KHU CHỢ CƯ DÂN', style: TextStyle(color: gold, fontWeight: FontWeight.bold, letterSpacing: 1.2)),
          SizedBox(height: 8),
          Text('Mua sắm dễ dàng – Kết nối cộng đồng',
            style: TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.bold)),
          SizedBox(height: 6),
          Text('Phiên bản thử nghiệm · TP.HCM', style: TextStyle(color: Colors.white70)),
        ]),
      ),
      const SizedBox(height: 16),
      TextField(
        onChanged: (v) => setState(() => query = v),
        decoration: InputDecoration(
          hintText: 'Tìm sản phẩm hoặc sạp hàng...',
          prefixIcon: const Icon(Icons.search),
          filled: true, fillColor: Colors.white,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide.none),
        ),
      ),
      const SizedBox(height: 16),
      Row(children: [
        _stat('100', 'Sạp mục tiêu'),
        const SizedBox(width: 12),
        _stat('10.000', 'Sản phẩm tối đa'),
      ]),
      const SizedBox(height: 22),
      const Text('Khám phá sạp hàng', style: TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
      const SizedBox(height: 12),
      ..._filtered().take(4).map(_stallCard),
    ],
  );

  Widget _stalls() => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const Text('Tất cả sạp hàng', style: TextStyle(fontSize: 21, fontWeight: FontWeight.bold)),
      const SizedBox(height: 12),
      TextField(onChanged: (v) => setState(() => query = v),
        decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Tìm sạp hàng')),
      const SizedBox(height: 12),
      ..._filtered().map(_stallCard),
    ],
  );

  List<Stall> _filtered() => stalls.where((s) =>
    '${s.name} ${s.owner} ${s.category}'.toLowerCase().contains(query.toLowerCase())).toList();

  Widget _stat(String value, String label) => Expanded(child: Container(
    padding: const EdgeInsets.all(15),
    decoration: BoxDecoration(color: const Color(0xFFFFF0D2), borderRadius: BorderRadius.circular(15)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(value, style: const TextStyle(color: red, fontSize: 25, fontWeight: FontWeight.w900)),
      Text(label, style: const TextStyle(color: Colors.brown)),
    ]),
  ));

  Widget _stallCard(Stall s) => Card(
    color: Colors.white,
    margin: const EdgeInsets.only(bottom: 10),
    child: ListTile(
      leading: Container(width: 48, height: 48,
        decoration: BoxDecoration(color: const Color(0xFFFFF0D2), borderRadius: BorderRadius.circular(12)),
        child: const Icon(Icons.storefront, color: red)),
      title: Text(s.name, style: const TextStyle(fontWeight: FontWeight.bold)),
      subtitle: Text('${s.owner} · ${s.category}\n${s.products}/100 sản phẩm'),
      isThreeLine: true,
      trailing: const Icon(Icons.chevron_right),
      onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => StallDetail(stall: s))),
    ),
  );
}

class StallDetail extends StatelessWidget {
  final Stall stall;
  const StallDetail({super.key, required this.stall});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(stall.name)),
    body: ListView(padding: const EdgeInsets.all(16), children: [
      const Icon(Icons.storefront, size: 70, color: red),
      Text(stall.owner, textAlign: TextAlign.center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
      Text('${stall.category} · ${stall.products}/100 sản phẩm', textAlign: TextAlign.center),
      const SizedBox(height: 18),
      const Text('Sản phẩm mẫu', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
      const ProductTile(name: 'Sản phẩm minh họa 01', price: '150.000đ', available: true),
      const ProductTile(name: 'Sản phẩm minh họa 02', price: '220.000đ', available: false),
    ]),
  );
}

class ProductTile extends StatelessWidget {
  final String name, price;
  final bool available;
  const ProductTile({super.key, required this.name, required this.price, required this.available});
  @override
  Widget build(BuildContext context) => Card(
    color: Colors.white,
    child: ListTile(
      leading: const CircleAvatar(backgroundColor: Color(0xFFFFF0D2), child: Icon(Icons.inventory_2, color: red)),
      title: Text(name),
      subtitle: Text(price),
      trailing: Chip(label: Text(available ? 'Còn hàng' : 'Bán hết'),
        backgroundColor: available ? const Color(0xFFE1F4E5) : const Color(0xFFFFE2E2)),
    ),
  );
}

class SellerPage extends StatelessWidget {
  const SellerPage({super.key});
  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(16), children: [
    const Text('Đăng ký mở sạp', style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold)),
    const SizedBox(height: 8),
    const Text('Tạo thông tin sạp và chọn gói thuê. Sạp chỉ được kích hoạt sau khi quản trị viên xác nhận đã nhận tiền.'),
    const SizedBox(height: 16),
    const Text('Bảng giá thuê sạp', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
    const PlanTile(label: '1 tháng', price: '250.000đ'),
    const PlanTile(label: '3 tháng', price: '700.000đ'),
    const PlanTile(label: '6 tháng', price: '1.300.000đ'),
    const PlanTile(label: '12 tháng', price: '2.000.000đ'),
    const SizedBox(height: 12),
    FilledButton.icon(onPressed: () => showDialog(context: context, builder: (_) => AlertDialog(
      title: const Text('Bản thử nghiệm'),
      content: const Text('Chức năng tạo đơn, QR ngân hàng và xác nhận thanh toán sẽ được kết nối ở giai đoạn tiếp theo.'),
      actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Đóng'))],
    )), icon: const Icon(Icons.store), label: const Text('Tạo yêu cầu mở sạp')),
  ]);
}

class PlanTile extends StatelessWidget {
  final String label, price;
  const PlanTile({super.key, required this.label, required this.price});
  @override
  Widget build(BuildContext context) => Card(color: Colors.white, child: ListTile(
    leading: const Icon(Icons.calendar_month, color: red),
    title: Text(label),
    trailing: Text(price, style: const TextStyle(color: red, fontWeight: FontWeight.bold)),
  ));
}

class AccountPage extends StatelessWidget {
  const AccountPage({super.key});
  @override
  Widget build(BuildContext context) => const PlaceholderPage(
    title: 'Tài khoản cư dân',
    subtitle: 'Đăng nhập, xác minh cư dân và quản lý sạp sẽ được kết nối ở giai đoạn tiếp theo.',
  );
}

class PlaceholderPage extends StatelessWidget {
  final String title, subtitle;
  const PlaceholderPage({super.key, required this.title, required this.subtitle});
  @override
  Widget build(BuildContext context) => Center(child: Padding(
    padding: const EdgeInsets.all(24),
    child: Column(mainAxisSize: MainAxisSize.min, children: [
      const Icon(Icons.construction, size: 54, color: red),
      const SizedBox(height: 12),
      Text(title, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold)),
      const SizedBox(height: 8),
      Text(subtitle, textAlign: TextAlign.center),
    ]),
  ));
}
