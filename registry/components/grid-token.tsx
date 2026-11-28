'use client'

import { LayoutGrid } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type GridTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function GridToken({ icon: Icon = LayoutGrid, ...props }: GridTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { GridToken, type GridTokenProps }
