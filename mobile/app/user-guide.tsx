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
import { radii, spacing } from '@/theme/tokens';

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

  const bg = isDarkMode ? theme.colors.gray[900] : theme.semantic.surface;
  const headerBg = isDarkMode ? theme.colors.gray[900] : theme.semantic.surface;
  const borderCol = isDarkMode ? theme.colors.gray[800] : theme.semantic.border;
  const textPrimary = isDarkMode ? theme.colors.gray[50] : theme.semantic.textPrimary;
  const iconCol = isDarkMode ? theme.colors.gray[300] : theme.semantic.textSecondary;
  const chipBg = isDarkMode ? theme.colors.gray[800] : theme.semantic.surfaceMuted;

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
            style={[styles.iconBtn, { backgroundColor: chipBg }]}
          >
            <ArrowLeft size={18} color={iconCol} />
          </Pressable>
          <View>
            <Text variant="h4" color={textPrimary}>
              User Guide
            </Text>
            <Text variant="caption" color={isDarkMode ? theme.colors.gray[400] : theme.semantic.textMuted}>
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
                  backgroundColor: chipBg,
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
            style={[styles.iconBtn, { backgroundColor: chipBg }]}
          >
            {isDarkMode ? (
              <Sun size={18} color={theme.colors.amber[400]} />
            ) : (
              <Moon size={18} color={iconCol} />
            )}
          </Pressable>
        </View>
      </View>

      {/* Module Selector Bar */}
      <View
        style={[
          styles.moduleStrip,
          {
            borderBottomColor: borderCol,
            backgroundColor: isDarkMode ? theme.colors.slate[900] : theme.semantic.background,
          },
        ]}
      >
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
                        ? theme.blue[900]
                        : theme.blue[50]
                      : isDarkMode
                        ? theme.colors.gray[800]
                        : theme.semantic.surface,
                    borderColor: selected ? theme.blue[500] : borderCol,
                  },
                ]}
              >
                <Icon
                  size={15}
                  color={
                    selected
                      ? isDarkMode
                        ? theme.blue[300]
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
                        ? theme.blue[300]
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
        <View style={{ gap: theme.spacing[1.5] }}>
          {tocHeadings.map((item, idx) => (
            <Pressable
              key={`${item.id}-${idx}`}
              onPress={() => jumpToHeading(item.id)}
              style={[
                styles.tocRow,
                {
                  paddingLeft: item.level === 3 ? theme.spacing[5] : theme.spacing[2.5],
                  borderColor: theme.semantic.border,
                  backgroundColor: theme.semantic.surfaceSubtle,
                },
              ]}
            >
              <Text
                variant={item.level === 2 ? 'bodySmall' : 'caption'}
                weight={item.level === 2 ? 'semibold' : 'regular'}
                color={theme.semantic.textPrimary}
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
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2.5],
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2.5],
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  iconBtn: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  moduleStrip: {
    borderBottomWidth: 1,
    paddingVertical: spacing[2.5],
  },
  moduleRow: {
    paddingHorizontal: spacing[3.5],
    gap: spacing[2],
  },
  moduleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  bodyContent: {
    padding: spacing[6],
    paddingTop: spacing[8],
    paddingBottom: spacing[10],
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  tocRow: {
    paddingVertical: spacing[2],
    paddingRight: spacing[2.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
});
