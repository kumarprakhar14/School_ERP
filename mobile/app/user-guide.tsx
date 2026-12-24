import React, { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  GraduationCap,
  List,
  Moon,
  Shield,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { Modal, Text } from '@/components/primitives';
import { extractMarkdownToc, MarkdownView } from '@/components/ui/MarkdownView';
import { GUIDE_MODULES, type GuideModuleMeta } from '@/content/guides';
import { useAuthStore } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';

const MODULE_ICONS: Record<GuideModuleMeta['id'], typeof BookOpen> = {
  home: BookOpen,
  'super-admin': Shield,
  admin: Users,
  teacher: UserCheck,
  student: GraduationCap,
  accounts: Calculator,
};

const STORAGE_THEME_KEY = 'userGuideTheme';

export default function UserGuideScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const headingYRef = useRef<Record<string, number>>({});

  const [activeId, setActiveId] = useState<GuideModuleMeta['id']>('home');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_THEME_KEY);
        if (active && saved === 'dark') {
          setIsDarkMode(true);
        }
      } catch {
        // Ignore storage read failure
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const toggleDarkMode = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(STORAGE_THEME_KEY, next ? 'dark' : 'light').catch(() => {});
      return next;
    });
  };

  const activeModule = useMemo(
    () => GUIDE_MODULES.find((m) => m.id === activeId) ?? GUIDE_MODULES[0]!,
    [activeId]
  );

  const tocHeadings = useMemo(
    () => extractMarkdownToc(activeModule.markdown),
    [activeModule.markdown]
  );

  const selectModule = (id: GuideModuleMeta['id']) => {
    headingYRef.current = {};
    setActiveId(id);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const jumpToHeading = (id: string) => {
    setTocOpen(false);
    const y = headingYRef.current[id];
    if (typeof y === 'number') {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
    }
  };

  const bg = isDarkMode ? '#111827' : theme.colors.white;
  const headerBg = isDarkMode ? '#111827' : theme.colors.white;
  const borderCol = isDarkMode ? '#1f2937' : theme.colors.gray[200];
  const textPrimary = isDarkMode ? '#f9fafb' : theme.colors.gray[900];
  const iconCol = isDarkMode ? '#d1d5db' : theme.colors.gray[600];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: bg }]}>
      {/* Sticky Header */}
      <View style={[styles.header, { backgroundColor: headerBg, borderBottomColor: borderCol }]}>
        <View style={styles.headerLeft}>
          <Pressable
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace(user ? '/' : '/login')
            }
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={[styles.iconBtn, { backgroundColor: isDarkMode ? '#1f2937' : theme.colors.gray[100] }]}
          >
            <ArrowLeft size={18} color={iconCol} />
          </Pressable>
          <View>
            <Text variant="h4" color={textPrimary}>
              User Guide
            </Text>
            <Text variant="caption" color={isDarkMode ? '#9ca3af' : theme.colors.gray[500]}>
              {activeModule.title}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {tocHeadings.length > 0 ? (
            <Pressable
              onPress={() => setTocOpen(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Open table of contents"
              style={[
                styles.actionPill,
                {
                  backgroundColor: isDarkMode ? '#1f2937' : theme.colors.gray[100],
                  borderColor: borderCol,
                },
              ]}
            >
              <List size={15} color={iconCol} />
              <Text variant="caption" weight="semibold" color={iconCol}>
                Contents
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={toggleDarkMode}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Toggle dark mode"
            style={[styles.iconBtn, { backgroundColor: isDarkMode ? '#1f2937' : theme.colors.gray[100] }]}
          >
            {isDarkMode ? <Sun size={18} color="#fbbf24" /> : <Moon size={18} color={iconCol} />}
          </Pressable>
        </View>
      </View>

      {/* Module Selector Bar */}
      <View style={[styles.moduleStrip, { borderBottomColor: borderCol, backgroundColor: isDarkMode ? '#0f172a' : theme.colors.gray[50] }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moduleRow}>
          {GUIDE_MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.id];
            const selected = mod.id === activeId;
            return (
              <Pressable
                key={mod.id}
                onPress={() => selectModule(mod.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                style={[
                  styles.moduleChip,
                  {
                    backgroundColor: selected
                      ? isDarkMode
                        ? '#1e3a8a'
                        : theme.blue[50]
                      : isDarkMode
                        ? '#1f2937'
                        : theme.colors.white,
                    borderColor: selected
                      ? theme.blue[500]
                      : borderCol,
                  },
                ]}
              >
                <Icon
                  size={15}
                  color={
                    selected
                      ? isDarkMode
                        ? '#93c5fd'
                        : theme.blue[700]
                      : iconCol
                  }
                />
                <Text
                  variant="caption"
                  weight={selected ? 'bold' : 'medium'}
                  color={
                    selected
                      ? isDarkMode
                        ? '#93c5fd'
                        : theme.blue[700]
                      : textPrimary
                  }
                >
                  {mod.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Markdown Body */}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator
      >
        <MarkdownView
          markdown={activeModule.markdown}
          darkMode={isDarkMode}
          onHeadingPosition={(id, y) => {
            headingYRef.current[id] = y;
          }}
        />
      </ScrollView>

      {/* Table of Contents Modal */}
      <Modal
        visible={tocOpen}
        onClose={() => setTocOpen(false)}
        title="On This Page"
        maxWidth={400}
      >
        <View style={{ gap: 6 }}>
          {tocHeadings.map((item, idx) => (
            <Pressable
              key={`${item.id}-${idx}`}
              onPress={() => jumpToHeading(item.id)}
              style={[
                styles.tocRow,
                {
                  paddingLeft: item.level === 3 ? 20 : 10,
                  borderColor: theme.colors.gray[100],
                  backgroundColor: theme.colors.gray[50],
                },
              ]}
            >
              <Text
                variant={item.level === 2 ? 'bodySmall' : 'caption'}
                weight={item.level === 2 ? 'semibold' : 'regular'}
                color={theme.colors.gray[800]}
              >
                {item.text}
              </Text>
            </Pressable>
          ))}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  moduleStrip: {
    borderBottomWidth: 1,
    paddingVertical: 10,
  },
  moduleRow: {
    paddingHorizontal: 14,
    gap: 8,
  },
  moduleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  bodyContent: {
    padding: 18,
    paddingBottom: 40,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  tocRow: {
    paddingVertical: 9,
    paddingRight: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
});
