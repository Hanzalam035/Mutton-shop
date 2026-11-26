import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Alert,
  Linking
} from 'react-native';
import {
  Role,
  CustomerCredit,
  COST_SOLD_MODE,
  SHOW_REPORTS_TO_STAFF,
  SHOW_WHATSAPP_TO_STAFF
} from './src/types';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState<Role>('admin');
  // Section 3.4.6: Remove pre-filled passwords
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState<string>('home');

  // Unified Customers & Credit Sheet (100% Pure Urdu)
  const [customers, setCustomers] = useState<CustomerCredit[]>([
    { id: '1', name: 'ملک سہیل', nameEn: '', phone: '03338889911', balance: 28000, lastDate: '2026-11-24', source: 'credit', isMember: true, agreedToMessages: true, lastBillId: '1002' },
    { id: '2', name: 'حاجی اسلم', nameEn: '', phone: '03214445566', balance: 8500, lastDate: '2026-11-22', source: 'credit', isMember: false, agreedToMessages: true, lastBillId: '0998' },
    { id: '3', name: 'عمران قریشی', nameEn: '', phone: '03015556677', balance: 0, lastDate: '2026-11-20', source: 'sale', isMember: true, agreedToMessages: true, lastBillId: '1001' }
  ]);

  // Customer Credit Default Alert Modal State (Section 3.1.4 & 3.1.5)
  const [showCreditAlert, setShowCreditAlert] = useState(false);
  const [alertDebtor, setAlertDebtor] = useState<CustomerCredit | null>(null);
  const [lastAlertedCustomerId, setLastAlertedCustomerId] = useState<string | null>(null);
  const [pendingSaveAfterAlert, setPendingSaveAfterAlert] = useState(false);

  // Edit Receipt & Udhaar Payment Recovery State (Credits Screen)
  const [showEditReceiptModal, setShowEditReceiptModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerCredit | null>(null);
  const [recoveryPayNow, setRecoveryPayNow] = useState('0');
  const [recoveredThisMonth, setRecoveredThisMonth] = useState(84000);

  // Sell Screen State — Client's Exact Field Order (Section 3.1.1 & 3.1.2)
  const [salePayMode, setSalePayMode] = useState<'cash' | 'credit'>('cash');
  const [saleCustName, setSaleCustName] = useState('');
  const [saleCustCell, setSaleCustCell] = useState('');
  const [saleTokenNo, setSaleTokenNo] = useState('');
  const [saleDiscountPct, setSaleDiscountPct] = useState('0');
  const [saleWeight, setSaleWeight] = useState(2.5);
  const [selectedMeat, setSelectedMeat] = useState<'mutton' | 'mince' | 'liver'>('mutton');
  const [saleAmountReceived, setSaleAmountReceived] = useState('4500');

  // Reports State (Section 3.2)
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'fortnightly' | 'monthly'>('monthly');
  const [reportFromDate, setReportFromDate] = useState('2026-11-01');
  const [reportToDate, setReportToDate] = useState('2026-11-24');

  // WhatsApp Broadcast State (Section 3.3)
  const [broadcastGroup, setBroadcastGroup] = useState<'all' | 'credit' | 'members'>('all');
  const [broadcastMsgType, setBroadcastMsgType] = useState<'rates' | 'reminder' | 'offer'>('rates');

  // Slaughter State
  const [animalType, setAnimalType] = useState<'GOAT' | 'SHEEP'>('GOAT');
  const [liveWeight, setLiveWeight] = useState('26.5');
  const [dressedWeight, setDressedWeight] = useState('14.6');

  // Normalize cell number: remove dashes, spaces, parentheses
  const normalizePhone = (raw: string) => {
    let digits = (raw || '').replace(/[\s\-().+]/g, '');
    if (digits.startsWith('92') && digits.length === 12) {
      digits = '0' + digits.slice(2);
    }
    return digits;
  };

  // Normalize Urdu & English name without stripping Urdu characters
  const normalizeName = (raw: string) => {
    return (raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^\u0600-\u06FFa-z0-9\s]/g, '')
      .replace(/\s+/g, ' ');
  };

  const findCustomer = (nameVal: string, cellVal: string): CustomerCredit | undefined => {
    const cleanName = normalizeName(nameVal);
    const cleanCell = normalizePhone(cellVal);
    return customers.find(c => {
      const cPhone = normalizePhone(c.phone);
      const cNameUr = normalizeName(c.name);
      const cNameEn = normalizeName(c.nameEn || '');
      const cellMatch = cleanCell.length >= 7 && cPhone && (cPhone === cleanCell || cPhone.endsWith(cleanCell));
      const nameMatch = cleanName.length >= 2 && (
        (cNameUr && (cNameUr.includes(cleanName) || cleanName.includes(cNameUr))) ||
        (cNameEn && (cNameEn.includes(cleanName) || cleanName.includes(cNameEn)))
      );
      return Boolean(cellMatch || nameMatch);
    });
  };

  // Section 3.1.5: Fire popup ONCE when Name or Cell entry is completed (onEndEditing/onBlur)
  const handleCustomerEntryComplete = () => {
    if (!saleCustName.trim() && !saleCustCell.trim()) {
      setLastAlertedCustomerId(null);
      return;
    }
    const matched = findCustomer(saleCustName, saleCustCell);
    if (!matched) return;

    if (!saleCustName.trim() && matched.name) setSaleCustName(matched.name);
    if (!saleCustCell.trim() && matched.phone) setSaleCustCell(matched.phone);

    if (matched.balance > 0 && lastAlertedCustomerId !== matched.id) {
      setLastAlertedCustomerId(matched.id);
      setPendingSaveAfterAlert(false);
      setAlertDebtor(matched);
      setShowCreditAlert(true);
    }
  };

  const getNetBillTotal = () => {
    const rate = selectedMeat === 'liver' ? 1200 : selectedMeat === 'mince' ? 1900 : 1800;
    const gross = Math.round(saleWeight * rate);
    const disc = Math.min(100, Math.max(0, parseFloat(saleDiscountPct) || 0));
    return Math.round(gross * (1 - disc / 100));
  };

  // Section 3.1.3 & 3.1.5: Fire popup again at Save Bill and link credit sale to Credit sheet
  const handleSaveBill = () => {
    const matched = findCustomer(saleCustName, saleCustCell);
    const netTotal = getNetBillTotal();
    const received = parseFloat(saleAmountReceived) || 0;
    const creditAdded = salePayMode === 'credit' ? Math.max(0, netTotal - received) || netTotal : Math.max(0, netTotal - received);

    if ((salePayMode === 'credit' || creditAdded > 0) && (!saleCustName.trim() || !normalizePhone(saleCustCell))) {
      Alert.alert('ضروری معلومات', 'ادھار بل محفوظ کرنے کے لیے گاہک کا نام اور موبائل نمبر دونوں درج کرنا لازمی ہیں۔');
      return;
    }

    if (matched && matched.balance > 0) {
      setAlertDebtor(matched);
      setPendingSaveAfterAlert(true);
      setShowCreditAlert(true);
      return;
    }

    commitBillToLedger();
  };

  const commitBillToLedger = () => {
    const netTotal = getNetBillTotal();
    const received = parseFloat(saleAmountReceived) || 0;
    const creditAdded = salePayMode === 'credit' ? Math.max(0, netTotal - received) || netTotal : Math.max(0, netTotal - received);
    const cleanPhone = normalizePhone(saleCustCell);
    const cleanName = saleCustName.trim() || 'نقد گاہک';
    const today = '2026-11-24';

    if (creditAdded > 0 || cleanPhone) {
      setCustomers(prev => {
        const idx = prev.findIndex(c => normalizePhone(c.phone) === cleanPhone || normalizeName(c.name) === normalizeName(cleanName));
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            name: cleanName,
            phone: cleanPhone || updated[idx].phone,
            balance: updated[idx].balance + creditAdded,
            lastDate: today,
            source: creditAdded > 0 ? 'credit' : updated[idx].source
          };
          return updated;
        }
        return [
          {
            id: 'C-' + (prev.length + 1),
            name: cleanName,
            phone: cleanPhone,
            balance: creditAdded,
            lastDate: today,
            source: creditAdded > 0 ? 'credit' : 'sale',
            isMember: false,
            agreedToMessages: true
          },
          ...prev
        ];
      });
    }

    if (cleanPhone) {
      const waTarget = '92' + cleanPhone.replace(/^0/, '');
      const msg = encodeURIComponent(`*گلزار مٹن شاپ راولپنڈی*\nگاہک: ${cleanName}\nکل بل: ${netTotal} روپے\nوصول شدہ: ${received} روپے\nشکریہ!`);
      Alert.alert('بل محفوظ ہو گیا', `بل کھاتہ میں درج ہو گیا ہے۔ واٹس ایپ رسید بھیجیں (${cleanPhone})؟`, [
        { text: 'بند کریں', style: 'cancel' },
        { text: 'واٹس ایپ بھیجیں', onPress: () => Linking.openURL(`https://wa.me/${waTarget}?text=${msg}`) }
      ]);
    } else {
      Alert.alert('بل محفوظ ہو گیا', 'نقد بل کامیابی کے ساتھ محفوظ کر لیا گیا ہے۔');
    }
  };

  // Section 3.2.3: Link period dropdown to From / To dates
  const handlePeriodSelect = (period: 'daily' | 'weekly' | 'fortnightly' | 'monthly') => {
    setReportPeriod(period);
    setReportToDate('2026-11-24');
    if (period === 'daily') setReportFromDate('2026-11-24');
    else if (period === 'weekly') setReportFromDate('2026-11-18');
    else if (period === 'fortnightly') setReportFromDate('2026-11-11');
    else setReportFromDate('2026-11-01');
  };

  const handleLogin = () => {
    const cleanPass = password.trim();
    if (!cleanPass) {
      Alert.alert('پاس ورڈ درکار ہے', 'براہ کرم اپنا پاس ورڈ درج کریں۔');
      return;
    }
    const expectedPass = userRole === 'admin' ? 'admin123' : 'staff123';
    if (cleanPass !== expectedPass) {
      setPassword('');
      Alert.alert(
        'غلط پاس ورڈ',
        userRole === 'admin'
          ? 'غلط ایڈمنسٹریٹر پاس ورڈ! صرف درست ایڈمن پاس ورڈ سے ہی لاگ ان ممکن ہے۔'
          : 'غلط عملہ پاس ورڈ! صرف درست اسٹاف پاس ورڈ سے ہی لاگ ان ممکن ہے۔'
      );
      return;
    }
    setPassword('');
    setIsAuthenticated(true);
    setActiveTab('home');
  };

  // ==========================================
  // SCREEN 1: LOGIN / ROLE GATEWAY (100% PURE URDU)
  // ==========================================
  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.loginContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#120E0D" />
        <View style={styles.loginCard}>
          <View style={styles.loginBadge}>
            <Text style={styles.loginBadgeText}>گلزار</Text>
          </View>
          <Text style={styles.loginUrduTitle}>گلزار مٹن شاپ راولپنڈی</Text>

          <View style={styles.rolePickerBox}>
            <TouchableOpacity
              onPress={() => { setUserRole('admin'); setPassword(''); }}
              style={[styles.roleBtn, userRole === 'admin' && styles.roleBtnActive]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>مالک / ایڈمنسٹریٹر</Text>
                <Text style={styles.roleSub}>مکمل رسائی: خریداری، منافع، رپورٹس اور کھاتہ</Text>
              </View>
              {userRole === 'admin' && <View style={styles.radioDot} />}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => { setUserRole('staff'); setPassword(''); }}
              style={[styles.roleBtn, userRole === 'staff' && styles.roleBtnActive]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>دکان عملہ / کیشیئر</Text>
                <Text style={styles.roleSub}>فروخت، ذبح، ریٹ اور ادھار (خریداری و رپورٹس مخفی)</Text>
              </View>
              {userRole === 'staff' && <View style={styles.radioDot} />}
            </TouchableOpacity>
          </View>

          <View style={{ marginTop: 16 }}>
            <Text style={styles.inputLabel}>
              {userRole === 'admin' ? 'ایڈمنسٹریٹر پاس ورڈ درج کریں:' : 'دکان عملہ پاس ورڈ درج کریں:'}
            </Text>
            <TextInput
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              style={styles.textInput}
              placeholder="پاس ورڈ درج کریں..."
              placeholderTextColor="#7A6F6A"
            />
          </View>

          <TouchableOpacity onPress={handleLogin} style={styles.loginSubmitBtn}>
            <Text style={styles.loginSubmitBtnText}>پورٹل میں داخل ہوں</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ==========================================
  // 100% PURE URDU TAB BAR IN CLIENT'S EXACT RTL ORDER:
  // گھر، عملہ، ریٹ، خریداری، ذبح، فروخت، ادھار، رپورٹس، گاہک، واٹس ایپ
  // ==========================================
  const isStaff = userRole === 'staff';
  const row1Tabs = [
    { key: 'home', urdu: 'گھر' },
    { key: 'staff', urdu: 'عملہ' },
    { key: 'rates', urdu: 'ریٹ' },
    ...(!isStaff ? [{ key: 'buy', urdu: 'خریداری' }] : []),
    { key: 'slaughter', urdu: 'ذبح' }
  ];

  const row2Tabs = [
    { key: 'sell', urdu: 'فروخت' },
    { key: 'credits', urdu: 'ادھار' },
    ...(!isStaff || SHOW_REPORTS_TO_STAFF ? [{ key: 'reports', urdu: 'رپورٹس' }] : []),
    ...(!isStaff || SHOW_WHATSAPP_TO_STAFF ? [
      { key: 'customers', urdu: 'گاہک' },
      { key: 'marketing', urdu: 'واٹس ایپ' }
    ] : [])
  ];

  const netBillTotal = getNetBillTotal();
  const dressedKgReport = 101.6;
  const soldKgReport = 14.5;
  const costSoldReport = COST_SOLD_MODE === 'COST_OF_MEAT_SOLD' ? Math.round(soldKgReport * 1338) : 708500;
  const consentedRecipients = customers.filter(c => {
    if (!c.agreedToMessages || !c.phone) return false;
    if (broadcastGroup === 'credit') return c.balance > 0;
    if (broadcastGroup === 'members') return c.isMember;
    return true;
  });

  return (
    <SafeAreaView style={styles.mainContainer}>
      <StatusBar barStyle="dark-content" backgroundColor="#E87688" />

      <View style={styles.topHeaderStrip}>
        <View>
          <Text style={styles.topHeaderUrdu}>گلزار مٹن شاپ راولپنڈی</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={styles.roleTag}>
            <Text style={styles.roleTagText}>{userRole === 'admin' ? 'مالک / ایڈمن' : 'دکان عملہ'}</Text>
          </View>
          <TouchableOpacity onPress={() => { setPassword(''); setIsAuthenticated(false); }} style={styles.logoutBtn}>
            <Text style={styles.logoutBtnText}>لاگ آؤٹ</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pure Urdu Double-Line Tab Bar */}
      <View style={styles.menuBarContainer}>
        <View style={styles.menuRow}>
          {row1Tabs.map(tab => (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.menuTabItem, activeTab === tab.key && styles.menuTabItemActive]}
            >
              <Text style={[styles.menuTabItemUrdu, activeTab === tab.key && styles.menuTabItemUrduActive]}>
                {tab.urdu}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.menuRow}>
          {row2Tabs.map(tab => (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.menuTabItem, activeTab === tab.key && styles.menuTabItemActive]}
            >
              <Text style={[styles.menuTabItemUrdu, activeTab === tab.key && styles.menuTabItemUrduActive]}>
                {tab.urdu}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 110 }} showsVerticalScrollIndicator={true}>
        {/* TAB: SELL (فروخت) */}
        {activeTab === 'sell' && (
          <View style={styles.whiteCard}>
            <Text style={styles.sectionUrduHeading}>کاؤنٹر فروخت اور حتمی بل</Text>

            {/* 1. Cash / Credit */}
            <Text style={styles.inputLabel}>1. طریقہ ادائیگی (نقد / ادھار):</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TouchableOpacity
                onPress={() => { setSalePayMode('cash'); setSaleAmountReceived(String(netBillTotal)); }}
                style={[styles.payModeBtn, salePayMode === 'cash' && { backgroundColor: '#37B26C' }]}
              >
                <Text style={[styles.payModeText, salePayMode === 'cash' && { color: '#120E0D' }]}>نقد</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setSalePayMode('credit'); setSaleAmountReceived('0'); }}
                style={[styles.payModeBtn, salePayMode === 'credit' && { backgroundColor: '#E68A3E' }]}
              >
                <Text style={[styles.payModeText, salePayMode === 'credit' && { color: '#120E0D' }]}>ادھار</Text>
              </TouchableOpacity>
            </View>

            {/* 2. Name (Separate Field) */}
            <Text style={styles.inputLabel}>2. گاہک کا نام:</Text>
            <TextInput
              value={saleCustName}
              onChangeText={setSaleCustName}
              onEndEditing={handleCustomerEntryComplete}
              onBlur={handleCustomerEntryComplete}
              placeholder="گاہک کا نام درج کریں..."
              placeholderTextColor="#7A6F6A"
              style={styles.textInput}
            />

            {/* 3. Cell No (Separate Field) */}
            <Text style={[styles.inputLabel, { marginTop: 10 }]}>3. موبائل نمبر:</Text>
            <TextInput
              value={saleCustCell}
              onChangeText={setSaleCustCell}
              onEndEditing={handleCustomerEntryComplete}
              onBlur={handleCustomerEntryComplete}
              keyboardType="phone-pad"
              placeholder="0300-1234567"
              placeholderTextColor="#7A6F6A"
              style={styles.textInput}
            />

            {/* 4. Token & 5. Discount */}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>4. ٹوکن نمبر:</Text>
                <TextInput value={saleTokenNo} onChangeText={setSaleTokenNo} placeholder="ٹوکن-42" placeholderTextColor="#7A6F6A" style={styles.textInput} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>5. رعایت %:</Text>
                <TextInput value={saleDiscountPct} onChangeText={setSaleDiscountPct} keyboardType="numeric" placeholder="0" placeholderTextColor="#7A6F6A" style={styles.textInput} />
              </View>
            </View>

            {/* 6. Total */}
            <View style={styles.totalRowBox}>
              <Text style={styles.inputLabel}>6. کل بل رقم:</Text>
              <Text style={styles.boldFigureText}>{netBillTotal} روپے</Text>
            </View>

            {/* 7. Net Bill Amount Received */}
            <Text style={[styles.inputLabel, { marginTop: 10 }]}>7. وصول شدہ خالص رقم (روپے):</Text>
            <TextInput
              value={saleAmountReceived}
              onChangeText={setSaleAmountReceived}
              keyboardType="numeric"
              style={[styles.textInput, { borderColor: '#37B26C', color: '#37B26C' }]}
            />

            <TouchableOpacity onPress={handleSaveBill} style={[styles.actionBtn, { backgroundColor: '#E66E82', marginTop: 14 }]}>
              <Text style={[styles.actionBtnText, { color: '#120E0D' }]}>بل محفوظ کریں</Text>
            </TouchableOpacity>

            {/* Large Microphone Button within Thumb Reach */}
            <TouchableOpacity
              onPress={() => Alert.alert('آواز سے بل اندراج', 'اردو صوتی شناخت فعال ہے۔')}
              style={[styles.actionBtn, { backgroundColor: '#1F1918', borderWidth: 1, borderColor: '#3B312E', marginTop: 10 }]}
            >
              <Text style={styles.actionBtnText}>آواز سے بل لکھوائیں — مائیکرو فون بٹن</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* TAB: REPORTS (رپورٹس) */}
        {activeTab === 'reports' && (!isStaff || SHOW_REPORTS_TO_STAFF) && (
          <View style={styles.whiteCard}>
            <Text style={styles.sectionUrduHeading}>کاروباری رپورٹس اور گوشوارہ</Text>

            <View style={{ flexDirection: 'row', gap: 6, marginVertical: 8 }}>
              {(['daily', 'weekly', 'fortnightly', 'monthly'] as const).map(p => (
                <TouchableOpacity
                  key={p}
                  onPress={() => handlePeriodSelect(p)}
                  style={[styles.cutChip, reportPeriod === p && styles.cutChipActive]}
                >
                  <Text style={styles.cutChipText}>
                    {p === 'daily' ? 'روزانہ' : p === 'weekly' ? 'ہفتہ وار' : p === 'fortnightly' ? 'پندرہ روزہ' : 'ماہانہ'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>تاریخ آغاز: {reportFromDate} — تاریخ اختتام: {reportToDate}</Text>

            <View style={{ marginTop: 12, gap: 8 }}>
              <View style={styles.repRow}>
                <Text style={styles.inputLabel}>تیار شدہ صافی گوشت:</Text>
                <Text style={styles.boldFigureText}>{dressedKgReport} کلو</Text>
              </View>
              <View style={styles.repRow}>
                <Text style={styles.inputLabel}>فروخت شدہ گوشت:</Text>
                <Text style={styles.boldFigureText}>{soldKgReport} کلو</Text>
              </View>
              <View style={styles.repRow}>
                <Text style={[styles.inputLabel, { color: '#E66E82' }]}>فروخت شدہ گوشت کی لاگت:</Text>
                <Text style={[styles.boldFigureText, { color: '#E66E82' }]}>{costSoldReport} روپے</Text>
              </View>
              <View style={[styles.repRow, { borderTopWidth: 1, borderColor: '#3B312E', paddingTop: 8 }]}>
                <Text style={styles.inputLabel}>تخمینی خالص منافع (تخمینہ):</Text>
                <Text style={[styles.boldFigureText, { color: '#37B26C' }]}>6,693 روپے</Text>
              </View>
            </View>
          </View>
        )}

        {/* TAB: CUSTOMERS (گاہکوں کی فہرست) */}
        {activeTab === 'customers' && (!isStaff || SHOW_WHATSAPP_TO_STAFF) && (
          <View style={styles.whiteCard}>
            <Text style={styles.sectionUrduHeading}>گاہکوں کی فہرست اور رضامندی</Text>
            {customers.map((c, idx) => (
              <View key={c.id} style={styles.debtorRow}>
                <View>
                  <Text style={styles.inputLabel}>{c.name} ({c.phone})</Text>
                  <Text style={{ fontSize: 12, color: '#A89C96' }}>ذریعہ: {c.source === 'credit' ? 'ادھار' : c.source === 'sale' ? 'فروخت' : 'دستی'}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    const next = [...customers];
                    next[idx] = { ...next[idx], agreedToMessages: !next[idx].agreedToMessages };
                    setCustomers(next);
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: 'bold', color: c.agreedToMessages ? '#37B26C' : '#A89C96' }}>
                    {c.agreedToMessages ? '[✓] پیغامات کی اجازت' : '[ ] پیغامات کی اجازت'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* TAB: WHATSAPP BROADCAST (واٹس ایپ) */}
        {activeTab === 'marketing' && (!isStaff || SHOW_WHATSAPP_TO_STAFF) && (
          <View style={styles.whiteCard}>
            <Text style={styles.sectionUrduHeading}>واٹس ایپ پیغام رسانی</Text>
            <Text style={styles.inputLabel}>وصول کنندگان کی تعداد: {consentedRecipients.length} رضامند گاہک</Text>
            <TouchableOpacity
              onPress={() => {
                if (consentedRecipients.length === 0) return;
                const target = '92' + normalizePhone(consentedRecipients[0].phone).replace(/^0/, '');
                Linking.openURL(`https://wa.me/${target}?text=${encodeURIComponent('السلام علیکم! گلزار مٹن شاپ راولپنڈی پر تازہ حلال گوشت دستیاب ہے۔')}`);
              }}
              style={[styles.actionBtn, { backgroundColor: '#37B26C', marginTop: 12 }]}
            >
              <Text style={[styles.actionBtnText, { color: '#120E0D' }]}>
                منتخب گروپ ({consentedRecipients.length} گاہکوں) کو واٹس ایپ پیغام بھیجیں
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* TAB: HOME (گھر) */}
        {activeTab === 'home' && (
          <View style={styles.whiteCard}>
            <Text style={styles.sectionUrduHeading}>آج کی کل فروخت آمدنی</Text>
            <Text style={styles.boldFigureText}>26,100 روپے</Text>
          </View>
        )}

        {/* TAB: CREDITS (ادھار) */}
        {activeTab === 'credits' && (
          <View style={styles.whiteCard}>
            <Text style={styles.sectionUrduHeading}>گاہکوں کا ادھار کھاتہ اور وصولی</Text>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={[styles.inputLabel, { color: '#E68A3E' }]}>کل بقایا: {customers.reduce((s, c) => s + c.balance, 0)} روپے</Text>
              <Text style={[styles.inputLabel, { color: '#37B26C' }]}>ماہانہ وصولی: {recoveredThisMonth} روپے</Text>
            </View>
            {customers.map(c => (
              <View key={c.id} style={[styles.debtorRow, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
                <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.inputLabel}>{c.name} — {c.phone} (بل نمبر {c.lastBillId || '-'})</Text>
                  <Text style={[styles.boldFigureText, { color: c.balance > 0 ? '#E68A3E' : '#37B26C' }]}>{c.balance} روپے</Text>
                </View>
                <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setEditingCustomer(c);
                      setRecoveryPayNow(String(c.balance));
                      setShowEditReceiptModal(true);
                    }}
                    style={[styles.actionBtn, { flex: 1, height: 38, backgroundColor: '#E66E82' }]}
                  >
                    <Text style={[styles.actionBtnText, { color: '#120E0D' }]}>رسید میں ترمیم / ادھار وصولی</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* EDIT RECEIPT & UDHAAR PAYMENT RECOVERY MODAL */}
      <Modal visible={showEditReceiptModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.creditWarningCard, { borderColor: '#E66E82' }]}>
            <Text style={[styles.modalTitle, { color: '#F5EFEA' }]}>رسید میں ترمیم اور ادھار وصولی</Text>
            {editingCustomer && (
              <View style={{ marginTop: 10, gap: 8 }}>
                <Text style={styles.inputLabel}>گاہک: {editingCustomer.name} ({editingCustomer.phone})</Text>
                <Text style={[styles.inputLabel, { color: '#E68A3E' }]}>موجودہ بقایا ادھار: {editingCustomer.balance} روپے</Text>
                <Text style={styles.inputLabel}>اب وصول ہونے والی رقم (روپے):</Text>
                <TextInput
                  value={recoveryPayNow}
                  onChangeText={setRecoveryPayNow}
                  keyboardType="numeric"
                  style={styles.textInput}
                />
                <Text style={[styles.inputLabel, { color: '#37B26C' }]}>
                  وصولی کے بعد نیا بقایا: {Math.max(0, editingCustomer.balance - (parseFloat(recoveryPayNow) || 0))} روپے
                </Text>
              </View>
            )}
            <TouchableOpacity
              onPress={() => {
                if (!editingCustomer) return;
                const paid = Math.max(0, parseFloat(recoveryPayNow) || 0);
                setCustomers(prev => prev.map(c => c.id === editingCustomer.id ? { ...c, balance: Math.max(0, c.balance - paid), lastDate: '2026-11-24' } : c));
                setRecoveredThisMonth(prev => prev + paid);
                setShowEditReceiptModal(false);
              }}
              style={[styles.modalDismissBtn, { backgroundColor: '#E66E82' }]}
            >
              <Text style={[styles.modalDismissBtnText, { color: '#120E0D' }]}>وصولی محفوظ کریں اور رسید اپڈیٹ کریں</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowEditReceiptModal(false)}
              style={[styles.modalDismissBtn, { backgroundColor: '#1F1918', borderWidth: 1, borderColor: '#3B312E', marginTop: 8 }]}
            >
              <Text style={styles.modalDismissBtnText}>بند کریں</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* CREDIT DEFAULT WARNING MODAL */}
      <Modal visible={showCreditAlert} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.creditWarningCard}>
            <Text style={styles.modalTitle}>ادھار ڈیفالٹ انتباہ</Text>
            {alertDebtor && (
              <View style={styles.debtDetailBox}>
                <Text style={styles.inputLabel}>گاہک کا نام: {alertDebtor.name}</Text>
                <Text style={styles.inputLabel}>موبائل نمبر: {alertDebtor.phone}</Text>
                <Text style={[styles.boldFigureText, { color: '#E68A3E' }]}>واجب الادا بقایا ادھار: {alertDebtor.balance} روپے</Text>
              </View>
            )}
            <TouchableOpacity
              onPress={() => {
                setShowCreditAlert(false);
                if (pendingSaveAfterAlert) {
                  setPendingSaveAfterAlert(false);
                  commitBillToLedger();
                }
              }}
              style={styles.modalDismissBtn}
            >
              <Text style={[styles.modalDismissBtnText, { color: '#120E0D' }]}>تصدیق کریں اور جاری رکھیں</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                if (!alertDebtor) return;
                const clean = normalizePhone(alertDebtor.phone).replace(/^0/, '');
                Linking.openURL(`https://wa.me/92${clean}?text=${encodeURIComponent(`محترم ${alertDebtor.name}! آپ کا بقایا ادھار ${alertDebtor.balance} روپے واجب الادا ہے۔`)}`);
              }}
              style={[styles.modalDismissBtn, { backgroundColor: '#37B26C', marginTop: 8 }]}
            >
              <Text style={[styles.modalDismissBtnText, { color: '#120E0D' }]}>واٹس ایپ یاد دہانی</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loginContainer: { flex: 1, backgroundColor: '#120E0D', justifyContent: 'center', padding: 20 },
  loginCard: { backgroundColor: '#241D1B', borderRadius: 28, padding: 24, borderWidth: 1, borderColor: '#3B312E' },
  loginBadge: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#E87688', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  loginBadgeText: { color: '#120E0D', fontSize: 18, fontWeight: '900' },
  loginUrduTitle: { fontFamily: 'Noto Sans Arabic', fontSize: 20, fontWeight: '800', color: '#F5EFEA', textAlign: 'center', marginTop: 12 },
  loginEnSub: { fontSize: 12, color: '#E66E82', fontWeight: 'bold', textAlign: 'center', marginTop: 2 },
  rolePickerBox: { marginTop: 20, gap: 10 },
  roleBtn: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: '#3B312E', backgroundColor: '#1F1918' },
  roleBtnActive: { borderColor: '#E66E82', backgroundColor: '#241D1B', borderWidth: 2 },
  roleTitle: { fontFamily: 'Noto Sans Arabic', fontSize: 15, fontWeight: 'bold', color: '#F5EFEA', textAlign: 'right' },
  roleSub: { fontFamily: 'Noto Sans Arabic', fontSize: 14, color: '#A89C96', marginTop: 2, textAlign: 'right' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E66E82' },
  inputLabel: { fontFamily: 'Noto Sans Arabic', fontSize: 15, fontWeight: 'bold', color: '#A89C96', marginBottom: 4, textAlign: 'right' },
  textInput: { height: 42, borderWidth: 1, borderColor: '#3B312E', borderRadius: 12, paddingHorizontal: 12, fontSize: 15, backgroundColor: '#120E0D', color: '#F5EFEA', textAlign: 'right' },
  loginSubmitBtn: { height: 48, borderRadius: 14, backgroundColor: '#E66E82', alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  loginSubmitBtnText: { fontFamily: 'Noto Sans Arabic', color: '#120E0D', fontWeight: 'bold', fontSize: 16 },
  mainContainer: { flex: 1, backgroundColor: '#120E0D' },
  topHeaderStrip: { backgroundColor: '#E87688', paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  topHeaderUrdu: { fontFamily: 'Noto Sans Arabic', fontSize: 17, fontWeight: '800', color: '#120E0D', textAlign: 'right' },
  topHeaderTitle: { fontSize: 10, fontWeight: '700', color: '#120E0D', textAlign: 'right' },
  roleTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: '#120E0D' },
  roleTagText: { fontFamily: 'Noto Sans Arabic', fontSize: 14, fontWeight: 'bold', color: '#F5EFEA' },
  logoutBtn: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#1F1918', borderWidth: 1, borderColor: '#3B312E' },
  logoutBtnText: { fontFamily: 'Noto Sans Arabic', color: '#F5EFEA', fontSize: 14, fontWeight: '600' },
  menuBarContainer: { backgroundColor: '#1F1918', borderBottomWidth: 1, borderColor: '#3B312E', padding: 8, gap: 6 },
  menuRow: { flexDirection: 'row-reverse', gap: 6 },
  menuTabItem: { flex: 1, paddingVertical: 6, paddingHorizontal: 2, borderRadius: 12, backgroundColor: '#241D1B', borderWidth: 1, borderColor: '#3B312E', alignItems: 'center', justifyContent: 'center' },
  menuTabItemActive: { backgroundColor: '#E66E82', borderColor: '#E66E82' },
  menuTabItemUrdu: { fontFamily: 'Noto Sans Arabic', fontSize: 15, fontWeight: '800', color: '#A89C96' },
  menuTabItemUrduActive: { color: '#120E0D' },
  menuTabItemText: { fontSize: 10, fontWeight: '700', color: '#A89C96' },
  menuTabItemTextActive: { color: '#120E0D' },
  whiteCard: { backgroundColor: '#241D1B', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#3B312E' },
  sectionUrduHeading: { fontFamily: 'Noto Sans Arabic', fontSize: 18, fontWeight: '800', color: '#F5EFEA', marginBottom: 10, textAlign: 'right' },
  boldFigureText: { fontSize: 16, fontWeight: '900', color: '#F5EFEA' },
  totalRowBox: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#120E0D', borderWidth: 1, borderColor: '#3B312E', padding: 10, borderRadius: 12, marginTop: 10 },
  actionBtn: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actionBtnText: { fontFamily: 'Noto Sans Arabic', color: '#F5EFEA', fontWeight: 'bold', fontSize: 15 },
  cutChip: { flex: 1, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#3B312E', backgroundColor: '#120E0D', alignItems: 'center' },
  cutChipActive: { backgroundColor: '#241D1B', borderColor: '#E66E82', borderWidth: 2 },
  cutChipText: { fontFamily: 'Noto Sans Arabic', fontSize: 14, fontWeight: 'bold', color: '#F5EFEA' },
  payModeBtn: { flex: 1, height: 42, borderRadius: 10, backgroundColor: '#1F1918', borderWidth: 1, borderColor: '#3B312E', alignItems: 'center', justifyContent: 'center' },
  payModeBtnActive: { backgroundColor: '#E66E82' },
  payModeText: { fontFamily: 'Noto Sans Arabic', fontSize: 15, fontWeight: 'bold', color: '#A89C96' },
  debtorRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#3B312E' },
  repRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 4 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  creditWarningCard: { backgroundColor: '#241D1B', borderRadius: 20, padding: 18, width: '100%', maxWidth: 360, borderWidth: 2, borderColor: '#E68A3E' },
  modalTitle: { fontFamily: 'Noto Sans Arabic', fontSize: 17, fontWeight: '900', color: '#E68A3E', textAlign: 'center' },
  debtDetailBox: { backgroundColor: '#120E0D', padding: 10, borderRadius: 12, marginTop: 10, borderWidth: 1, borderColor: '#3B312E' },
  modalDismissBtn: { height: 44, backgroundColor: '#E66E82', borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  modalDismissBtnText: { fontFamily: 'Noto Sans Arabic', color: '#F5EFEA', fontWeight: 'bold', fontSize: 14 }
});
