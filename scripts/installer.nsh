# Two pages shown before installing: the privacy policy, and whether to turn on remote
# access. electron-builder includes this file (package.json, build.nsis.include) and puts
# the "licensePage" macro in front of the install page; silent installs skip both, and the
# app then asks on first launch.

!include nsDialogs.nsh
!include LogicLib.nsh

!define REMOTE_ACCESS_FILE "$APPDATA\${APP_PACKAGE_NAME}\remote-access.json"

!ifndef BUILD_UNINSTALLER
  Var RemoteAccess      # "on", "off", or empty when the question wasn't answered here
  Var RemoteAccessOff   # radio buttons
  Var RemoteAccessOn
!endif

!macro licensePage
  !define MUI_PAGE_HEADER_TEXT "Privacy policy"
  !define MUI_PAGE_HEADER_SUBTEXT "What ${PRODUCT_NAME} stores on this computer and what it sends."
  !define MUI_LICENSEPAGE_TEXT_TOP "Scroll down to read the whole policy."
  !define MUI_LICENSEPAGE_TEXT_BOTTOM "You choose whether to turn on remote access on the next page."
  !define MUI_LICENSEPAGE_BUTTON "&Next >"
  !insertmacro MUI_PAGE_LICENSE "${PROJECT_DIR}\build\PRIVACY.txt"

  Page custom RemoteAccessPage RemoteAccessLeave

  Function RemoteAccessPage
    ${If} ${isUpdated}
      Abort
    ${EndIf}

    # Start from the earlier answer, if there is one
    ${If} $RemoteAccess == ""
    ${AndIf} ${FileExists} "${REMOTE_ACCESS_FILE}"
      StrCpy $RemoteAccess "off"
      ClearErrors
      FileOpen $0 "${REMOTE_ACCESS_FILE}" r
      ${IfNot} ${Errors}
        FileRead $0 $1
        FileClose $0
        StrCpy $1 $1 15   # {"enabled":true}
        ${If} $1 == '{"enabled":true'
          StrCpy $RemoteAccess "on"
        ${EndIf}
      ${EndIf}
    ${EndIf}

    !insertmacro MUI_HEADER_TEXT "Remote access" "Do you want to reach this server from outside your home?"
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ${NSD_CreateRadioButton} 0 0 100% 10u "&Keep remote access off"
    Pop $RemoteAccessOff
    ${NSD_CreateLabel} 12u 11u -12u 18u "The app works on this computer and on your home network. It opens no public address."
    Pop $0
    ${NSD_CreateRadioButton} 0 34u 100% 10u "&Turn on remote access"
    Pop $RemoteAccessOn
    ${NSD_CreateLabel} 12u 45u -12u 36u "The app gives this computer a public web address through a free service called localtunnel. Anyone who has the address can reach your sign-in page, and what you stream over it passes through localtunnel's servers."
    Pop $0
    ${NSD_CreateLabel} 0 88u 100% 10u "You can change this at any time in the app, in Profile > Devices."
    Pop $0

    # 1.0.0 always opened the tunnel and kept no choice. Say so, and preselect nothing, so
    # that nobody who relies on it loses it by clicking through.
    ${If} $RemoteAccess == "on"
      ${NSD_Check} $RemoteAccessOn
    ${ElseIf} $RemoteAccess == "off"
      ${NSD_Check} $RemoteAccessOff
    ${ElseIf} ${FileExists} "$APPDATA\${APP_PACKAGE_NAME}\device_id.txt"
      ${NSD_CreateLabel} 0 104u 100% 28u "The version you have now always has remote access on. If you sign in on the Cineora website or away from home, turn it on to keep that working."
      Pop $0
    ${Else}
      ${NSD_Check} $RemoteAccessOff
    ${EndIf}

    nsDialogs::Show
  FunctionEnd

  Function RemoteAccessLeave
    ${NSD_GetState} $RemoteAccessOn $0
    ${NSD_GetState} $RemoteAccessOff $1
    ${If} $0 == ${BST_CHECKED}
      StrCpy $RemoteAccess "on"
    ${ElseIf} $1 == ${BST_CHECKED}
      StrCpy $RemoteAccess "off"
    ${Else}
      MessageBox MB_OK|MB_ICONINFORMATION "Choose whether to keep remote access off or turn it on."
      Abort
    ${EndIf}
  FunctionEnd
!macroend

# The app reads the same file (desktop/remoteAccess.js)
!macro customInstall
  ${If} $RemoteAccess != ""
    CreateDirectory "$APPDATA\${APP_PACKAGE_NAME}"
    ClearErrors
    FileOpen $0 "${REMOTE_ACCESS_FILE}" w
    ${IfNot} ${Errors}
      ${If} $RemoteAccess == "on"
        FileWrite $0 '{"enabled":true}$\n'
      ${Else}
        FileWrite $0 '{"enabled":false}$\n'
      ${EndIf}
      FileClose $0
    ${EndIf}
  ${EndIf}
!macroend
