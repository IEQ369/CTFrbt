"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  FiFolder,
  FiFolderMinus,
  FiFile,
  FiLock,
  FiLogOut,
} from "react-icons/fi";
import { signOut, useSession } from "next-auth/react";
import { rememberOrigin } from "@/lib/terminal/entrance";
import type { Session } from "next-auth";
import { useTerminal } from "@/lib/terminal/TerminalContext";
import { fetchCached } from "@/lib/terminal/cache";
import { quotePath } from "@/lib/terminal/paths";
import { useEventState } from "./event/EventState";

interface TreeNode {
  label: string;
  href?: string;
  command?: string;
  icon?: "folder" | "file" | "locked";
  children?: TreeNode[];
  solved?: boolean;
}

function TreeItem({
  node,
  depth = 0,
  pathname,
  isAdmin,
}: {
  node: TreeNode;
  depth?: number;
  pathname: string;
  isAdmin: boolean;
}) {
  const [isOpen, setIsOpen] = useState(depth === 0);
  const hasChildren = node.children && node.children.length > 0;
  const isActive = node.href === pathname || false;

  const { status } = useSession();
  const { executeCommand } = useTerminal();
  const router = useRouter();

  const icon = hasChildren ? (
    isOpen ? (
      <FiFolderMinus size={14} />
    ) : (
      <FiFolder size={14} />
    )
  ) : node.icon === "locked" ? (
    <FiLock size={14} />
  ) : (
    <FiFile size={14} />
  );

  const activate = (e: React.SyntheticEvent) => {
    if (hasChildren) {
      setIsOpen(!isOpen);
      return;
    }

    if (node.href) {
      e.preventDefault();
      router.push(node.href);
      return;
    }

    if (node.command) {
      e.preventDefault();
      if (status === "unauthenticated") {
        router.push("/auth/signin");
        return;
      }

      if (pathname !== "/dashboard") {
        router.push("/dashboard");
      }
      rememberOrigin(e.currentTarget);
      executeCommand(node.command);
    }
  };

  const content = (
    <div
      className={`tree-item ${isActive ? "active" : ""} ${node.solved ? "solved" : ""} ${node.icon === "locked" ? "locked" : ""}`}
      style={{ paddingLeft: `${14 + depth * 16}px` }}
      onClick={activate}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        activate(e);
      }}
      role="button"
      tabIndex={0}
      aria-expanded={hasChildren ? isOpen : undefined}
    >
      <span className="tree-icon" style={{ fontSize: "15px" }}>
        {icon}
      </span>
      <span style={{ fontSize: "15px" }}>{node.label}</span>
    </div>
  );

  return (
    <li>
      {content}
      {hasChildren && isOpen && (
        <ul className="file-tree">
          {node.children!.map((child) => (
            <TreeItem
              key={child.label}
              node={child}
              depth={depth + 1}
              pathname={pathname}
              isAdmin={isAdmin}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function Sidebar({ session }: { session: Session | null }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const isAdmin = !!session?.user?.isAdmin;

  const { status } = useSession();
  const [categories, setCategories] = useState<string[]>([]);

  // Content appears when the event starts, so the listing is read again then.
  const { config, clockOffset } = useEventState();
  const started =
    !config?.startTime ||
    Date.parse(config.startTime) <= Date.now() + clockOffset;

  // Real categories come from the (client-cached) challenge listing, so a
  // custom category created by the admin shows up without touching this file.
  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = (force: boolean) => {
      fetchCached("/api/challenges", force)
        .then((data) => {
          const cats = (data as { categories?: string[] }).categories;
          if (!cancelled) setCategories(cats ?? []);
        })
        .catch(() => {
          if (!cancelled) retry = setTimeout(() => load(true), 5000);
        });
    };
    load(started);
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
  }, [status, started]);

  const fileTree = useMemo<TreeNode[]>(
    () => [
      {
        label: "challenges",
        icon: "folder",
        command: "ls ~/challenges",
        children: categories.map((category) => ({
          label: category,
          icon: "folder" as const,
          command: `ls ${quotePath(`~/challenges/${category}`)}`,
        })),
      },
      { label: "scoreboard", icon: "file", command: "scoreboard" },
      { label: "rules", icon: "file", command: "rules" },
      { label: "anuncios", icon: "file", command: "anuncios" },
      { label: "perfil", icon: "file", command: "perfil" },
      ...(isAdmin
        ? [{ label: "admin", icon: "file" as const, href: "/admin" }]
        : []),
    ],
    [categories, isAdmin],
  );

  return (
    <>
      <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
        <div className="sidebar-header">
          <span>Explorer</span>
          <button
            className="sidebar-toggle"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? "Expand" : "Collapse"}
          >
            {collapsed ? "›" : "‹"}
          </button>
        </div>
        <nav className="sidebar-content">
          <ul className="file-tree">
            {fileTree.map((node) => (
              <TreeItem
                key={node.label}
                node={node}
                pathname={pathname}
                isAdmin={isAdmin}
              />
            ))}
          </ul>
        </nav>
        <button
          type="button"
          className="sidebar-logout"
          onClick={() => void signOut({ callbackUrl: "/" })}
        >
          <FiLogOut size={14} />
          Cerrar sesión
        </button>
      </aside>
      {collapsed && (
        <button
          className="sidebar-toggle floating-toggle"
          onClick={() => setCollapsed(false)}
          title="Expand sidebar"
        >
          ›
        </button>
      )}
    </>
  );
}
