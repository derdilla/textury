import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProjectsStore } from '@/shared/stores/projectsStore'
import { useEditorFileTree, type EditorFileTree, type FileMetadata } from '@/features/editor/composables/editorFileTree'
import type { Compiler, ProjectId, ProjectPermissionLevel } from '@/api/types'
import { useCompilerOutputStore } from '@/features/editor/stores/compilerOutputStore'
import { useLastOpenDocumentsStore } from '@/features/editor/stores/lastOpenDocumentStore'
import { useProjectMembersStore } from '@/features/projects/stores/projectMembersStore'

let resetLogHandle: null | (() => void) = null;
let logHandle: null | (() => void) = null;
let setPdfHandle: null | (() => void) = null;
let updateTitleHandle: null | (() => void) = null;
let updateOwnerHandle: null | (() => void) = null;
let updateMembersHandle: null | (() => void) = null;
let updatePermsHandle: null | (() => void) = null;
let kickedHandle: null | (() => void) = null;

export const useEditorSession = () => {
  const route = useRoute()
  const router = useRouter()
  const projectsStore = useProjectsStore()

  const projectId = computed(() => route.params.id as ProjectId | undefined)
  const projectSummary = computed(() => projectId.value ? projectsStore.getProjectById(projectId.value) : undefined)

  const permissionLevel = computed<ProjectPermissionLevel>(() => {
    if (!projectId.value) return 'view'
    return projectsStore.getPermissionLevel(projectId.value) ?? 'view'
  })

  const canCompile = computed(() => permissionLevel.value === 'edit' || permissionLevel.value === 'compile')
  const canEdit = computed(() => permissionLevel.value === 'edit')

  const restrictionReason = computed(() => {
    if (permissionLevel.value === 'view') {
      return 'You can only view files. Editing and compiling are disabled.'
    }
    if (permissionLevel.value === 'compile') {
      return 'You can view and compile files, but editing is disabled.'
    }
    return ''
  })

  const currentTree = computed<EditorFileTree | null>(() => {
    if (!projectId.value) return null;
    return useEditorFileTree(projectId.value);
  });
  const openDocumentUUID = computed(() => route.query.file?.toString() || null);
  const openDocument = computed((): Extract<FileMetadata, { kind: 'text' }> | null => {
    if (!openDocumentUUID.value) {
      console.info('No open file in path');
      return null;
    }
    const file = currentTree.value?.lookupEntryByUUID(openDocumentUUID.value);
    if (!file) {
      console.warn("Open file doesn't exist");
      closeFile();
      return null;
    }
    if (file.kind !== 'text') {
      console.warn('Invariant violated: non-text file opened');
      closeFile();
      return null;
    }
    return file;
  });

  const awareness = computed(() => currentTree.value?.ws.awareness);

  function selectFile(uuid: string | null) {
    router.replace({ query: { ...route.query, file: uuid || undefined } })
  }

  function closeFile() {
    selectFile(null);
  }

  // Restore last file opened in project
  const lastOpen = useLastOpenDocumentsStore();
  watch(projectId, (newProjectId) => {
    if (!newProjectId) return;
    const last = lastOpen.get(newProjectId);
    if (last) selectFile(last)
  }, { immediate: true });
  watch(openDocumentUUID, (newUUID) => {
    if (!projectId.value) return;
    lastOpen.update(projectId.value, newUUID);
  });

  function compile(compiler: Compiler) {
    if (!openDocument.value) return;
    currentTree.value?.ws.send({
      t: 'compile',
      uuid: openDocument.value.uuid,
      compiler,
    })
  }

  const outputStore = useCompilerOutputStore();
  watch(() => currentTree.value?.ws, (ws) => {
    outputStore.resetCompilerState();
    if (!ws) return;

    if (resetLogHandle) resetLogHandle();
    resetLogHandle = ws.on('resetLog', (msg) => {
      if (msg.uuid === openDocument.value?.uuid) {
        outputStore.setLog(null);
      }
    });

    if (logHandle) logHandle();
    logHandle = ws.on('log', (msg) => {
      if (msg.uuid === openDocument.value?.uuid) {
        let type: 'ok' | 'warn' | 'err' = 'ok';
        const lowercase = msg.data.toLowerCase();
        if (lowercase.indexOf('warn') !== -1) type = 'warn';
        if (lowercase.indexOf('err') !== -1) type = 'err';
        const existing = outputStore.state.log || "";
        outputStore.setLog(`${existing}\n${msg.data}`, type);
      }
    });

    if (setPdfHandle) setPdfHandle();
    setPdfHandle = ws.on('setPdf', (msg) => {
      if (msg.content && msg.uuid === openDocument.value?.uuid) {
        outputStore.setCompiledPdf(msg.content);
      }
    });

    if (updateTitleHandle) updateTitleHandle();
    updateTitleHandle = ws.on('titleUpdated', (msg) => {
      if (!projectSummary.value) return;
      projectSummary.value.title = msg.title;
    });

    if (updateOwnerHandle) updateOwnerHandle();
    updateOwnerHandle = ws.on('ownerUpdated', (msg) => {
      if (!projectSummary.value) return;
      projectSummary.value.owner = msg.owner;
    });

    if (updateMembersHandle) updateMembersHandle();
    updateMembersHandle = ws.on('membersUpdated', (msg) => {
      if (!projectSummary.value || !projectId.value) return;
      projectSummary.value.members = msg.members;
      // There is not a single source of truth for members
      const membersStore = useProjectMembersStore();
      membersStore.fetchMembers(projectId.value);
    });

    if (updatePermsHandle) updatePermsHandle();
    updatePermsHandle = ws.on('permissionsUpdated', (msg) => {
      if (!projectSummary.value) return;
      projectSummary.value.permissions = msg.permissions;
    });

    if (kickedHandle) kickedHandle();
    kickedHandle = ws.on('kicked', (_) => {
      if (!projectId.value) return;
      projectsStore.clearEverythingOfProject(projectId.value)
      router.push('/kicked');
    });
  }, { deep: true, immediate: true })

  return {
    projectId,
    openDocument,
    projectSummary,
    currentTree,
    permissionLevel,
    canCompile,
    canEdit,
    restrictionReason,
    selectFile,
    closeFile,
    awareness,
    compile,
  }
}
